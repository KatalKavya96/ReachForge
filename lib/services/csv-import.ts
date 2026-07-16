import Papa from "papaparse";
import { z } from "zod";
import { db } from "../db";
import { leadInputSchema } from "../validation";

export const csvMappingSchema = z.object({
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  name: z.string().optional(),
  company: z.string(),
  title: z.string().optional(),
  email: z.string(),
  country: z.string().optional(),
  region: z.string().optional(),
  location: z.string().optional(),
  website: z.string().optional(),
  tags: z.string().optional(),
});

export type CsvMapping = z.infer<typeof csvMappingSchema>;
type RawRow = Record<string, string>;

export function parseCsv(content: string) {
  const result = Papa.parse<RawRow>(content, { header: true, skipEmptyLines: "greedy", transformHeader: (header) => header.trim() });
  return { headers: result.meta.fields ?? [], rows: result.data, parseErrors: result.errors.map((error) => ({ row: error.row, code: error.code, message: error.message })) };
}

export function inferMapping(headers: string[]): Partial<CsvMapping> {
  const normalized = new Map(headers.map((header) => [header.toLowerCase().replace(/[^a-z0-9]/g, ""), header]));
  const find = (...aliases: string[]) => aliases.map((alias) => normalized.get(alias)).find(Boolean);
  return {
    firstName: find("firstname", "first"), lastName: find("lastname", "last"), name: find("name", "fullname"),
    company: find("company", "organization", "organisation"), title: find("title", "role", "jobtitle"), email: find("email", "emailaddress"),
    country: find("country"), region: find("region", "state"), location: find("location", "city"), website: find("website", "companywebsite", "domain"), tags: find("tags", "tag"),
  };
}

function mapped(row: RawRow, mapping: CsvMapping) {
  const fullName = mapping.name ? row[mapping.name]?.trim() : "";
  const [firstFromName, ...lastFromName] = fullName.split(/\s+/).filter(Boolean);
  return {
    firstName: mapping.firstName ? row[mapping.firstName] : firstFromName,
    lastName: mapping.lastName ? row[mapping.lastName] : lastFromName.join(" "),
    company: row[mapping.company],
    title: mapping.title ? row[mapping.title] : undefined,
    email: row[mapping.email],
    country: mapping.country ? row[mapping.country] : undefined,
    region: mapping.region ? row[mapping.region] : undefined,
    location: mapping.location ? row[mapping.location] : undefined,
    website: mapping.website ? normalizeWebsite(row[mapping.website]) : undefined,
    tags: mapping.tags ? row[mapping.tags]?.split(/[;,]/).map((tag) => tag.trim()).filter(Boolean) : [],
  };
}

function normalizeWebsite(value?: string) {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function previewCsv(content: string, mappingInput?: Partial<CsvMapping>) {
  const parsed = parseCsv(content);
  const mapping = csvMappingSchema.parse({ ...inferMapping(parsed.headers), ...mappingInput });
  const seen = new Set<string>();
  const rows = parsed.rows.map((row, index) => {
    const result = leadInputSchema.safeParse(mapped(row, mapping));
    if (!result.success) return { rowNumber: index + 2, raw: row, accepted: false, duplicate: false, errors: result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) };
    const duplicate = seen.has(result.data.email);
    seen.add(result.data.email);
    return { rowNumber: index + 2, raw: row, normalized: result.data, accepted: !duplicate, duplicate, errors: duplicate ? ["Duplicate email in file"] : [] };
  });
  return { headers: parsed.headers, mapping, rows, parseErrors: parsed.parseErrors, totals: { total: rows.length, accepted: rows.filter((row) => row.accepted).length, rejected: rows.filter((row) => !row.accepted).length, duplicates: rows.filter((row) => row.duplicate).length } };
}

export async function createImportBatch(workspaceId: string, filename: string, content: string, mappingInput?: Partial<CsvMapping>, source = "csv") {
  const preview = previewCsv(content, mappingInput);
  const existing = await db.lead.findMany({ where: { workspaceId, normalizedEmail: { in: preview.rows.flatMap((row) => row.normalized ? [row.normalized.email] : []) } }, select: { normalizedEmail: true } });
  const existingEmails = new Set(existing.map((lead) => lead.normalizedEmail));
  const suppression = await db.suppression.findMany({ where: { workspaceId, normalizedEmail: { in: preview.rows.flatMap((row) => row.normalized ? [row.normalized.email] : []) } }, select: { normalizedEmail: true } });
  const suppressedEmails = new Set(suppression.map((item) => item.normalizedEmail));
  const finalRows = preview.rows.map((row) => {
    if (!row.normalized) return row;
    if (existingEmails.has(row.normalized.email)) return { ...row, accepted: false, duplicate: true, errors: [...row.errors, "Lead already exists in workspace"] };
    if (suppressedEmails.has(row.normalized.email)) return { ...row, accepted: false, errors: [...row.errors, "Email is permanently suppressed"] };
    return row;
  });
  return db.importBatch.create({
    data: {
      workspaceId, filename, source, status: "PREVIEW", columnMapping: preview.mapping, totalRows: finalRows.length,
      rejectedRows: finalRows.filter((row) => !row.accepted).length, duplicateRows: finalRows.filter((row) => row.duplicate).length,
      rows: { create: finalRows.map((row) => ({ rowNumber: row.rowNumber, rawData: row.raw, normalizedData: row.normalized ?? undefined, accepted: row.accepted, duplicate: row.duplicate, errors: row.errors })) },
    },
    include: { rows: { orderBy: { rowNumber: "asc" }, take: 100 } },
  });
}

export async function processImportBatch(batchId: string, batchSize = 100) {
  const batch = await db.importBatch.findUniqueOrThrow({ where: { id: batchId } });
  await db.importBatch.update({ where: { id: batchId }, data: { status: "PROCESSING" } });
  let acceptedRows = 0;
  while (true) {
    const rows = await db.importRow.findMany({ where: { batchId, accepted: true, leadId: null }, orderBy: { rowNumber: "asc" }, take: batchSize });
    if (!rows.length) break;
    for (const row of rows) {
      const parsed = leadInputSchema.safeParse(row.normalizedData);
      if (!parsed.success) {
        await db.importRow.update({ where: { id: row.id }, data: { accepted: false, errors: parsed.error.issues.map((issue) => issue.message) } });
        continue;
      }
      try {
        const lead = await db.lead.create({ data: { workspaceId: batch.workspaceId, ...parsed.data, normalizedEmail: parsed.data.email, sources: { create: { provider: batch.source, metadata: { importBatchId: batch.id, rowNumber: row.rowNumber } } } } });
        await db.importRow.update({ where: { id: row.id }, data: { leadId: lead.id } });
        acceptedRows += 1;
      } catch {
        await db.importRow.update({ where: { id: row.id }, data: { accepted: false, duplicate: true, errors: ["Duplicate detected during import"] } });
      }
    }
    await db.importBatch.update({ where: { id: batchId }, data: { processedRows: { increment: rows.length }, acceptedRows: { increment: acceptedRows } } });
    acceptedRows = 0;
  }
  const counts = await db.importRow.groupBy({ by: ["accepted"], where: { batchId }, _count: true });
  const accepted = counts.find((item) => item.accepted === true)?._count ?? 0;
  const rejected = counts.find((item) => item.accepted === false)?._count ?? 0;
  return db.importBatch.update({ where: { id: batchId }, data: { status: "COMPLETE", processedRows: batch.totalRows, acceptedRows: accepted, rejectedRows: rejected, completedAt: new Date() } });
}
