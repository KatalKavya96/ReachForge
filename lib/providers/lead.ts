import { z } from "zod";
import { getEnv } from "../env";

export type CompanySearch = { query?: string; industry?: string; country?: string; page?: number; pageSize?: number };
export type ContactSearch = { companyId?: string; domain?: string; titles?: string[]; page?: number; pageSize?: number };
export type ProviderCompany = { externalId: string; name: string; website?: string; industry?: string; country?: string; raw?: unknown };
export type ProviderContact = { externalId: string; firstName?: string; lastName?: string; title?: string; email?: string; companyExternalId?: string; raw?: unknown };

export interface LeadProvider {
  name: string;
  searchCompanies(input: CompanySearch): Promise<ProviderCompany[]>;
  findContacts(input: ContactSearch): Promise<ProviderContact[]>;
  getCompany(externalId: string): Promise<ProviderCompany | null>;
  getContact(externalId: string): Promise<ProviderContact | null>;
  healthCheck(): Promise<{ ok: boolean; detail?: string }>;
}

const apolloCompanySchema = z.object({ id: z.string(), name: z.string(), website_url: z.string().nullish(), industry: z.string().nullish(), country: z.string().nullish() }).passthrough();
const apolloContactSchema = z.object({ id: z.string(), first_name: z.string().nullish(), last_name: z.string().nullish(), title: z.string().nullish(), email: z.string().nullish(), organization_id: z.string().nullish() }).passthrough();

export class ApolloLeadProvider implements LeadProvider {
  name = "apollo";
  constructor(private apiKey = getEnv().APOLLO_API_KEY, private baseUrl = getEnv().APOLLO_BASE_URL) {}

  private async request(path: string, body?: Record<string, unknown>) {
    if (!this.apiKey) throw new Error("Apollo is not configured");
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "Cache-Control": "no-cache", "X-Api-Key": this.apiKey },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new Error(`Apollo request failed with status ${response.status}`);
    return response.json() as Promise<unknown>;
  }

  async searchCompanies(input: CompanySearch) {
    const data = await this.request("/mixed_companies/search", { q_organization_name: input.query, organization_industry_tag_ids: input.industry ? [input.industry] : undefined, organization_locations: input.country ? [input.country] : undefined, page: input.page ?? 1, per_page: input.pageSize ?? 25 }) as { organizations?: unknown[] };
    return (data.organizations ?? []).map((item) => apolloCompanySchema.parse(item)).map((company) => ({ externalId: company.id, name: company.name, website: company.website_url ?? undefined, industry: company.industry ?? undefined, country: company.country ?? undefined, raw: company }));
  }

  async findContacts(input: ContactSearch) {
    const data = await this.request("/mixed_people/search", { organization_ids: input.companyId ? [input.companyId] : undefined, q_organization_domains: input.domain, person_titles: input.titles, page: input.page ?? 1, per_page: input.pageSize ?? 25 }) as { people?: unknown[] };
    return (data.people ?? []).map((item) => apolloContactSchema.parse(item)).map((contact) => ({ externalId: contact.id, firstName: contact.first_name ?? undefined, lastName: contact.last_name ?? undefined, title: contact.title ?? undefined, email: contact.email ?? undefined, companyExternalId: contact.organization_id ?? undefined, raw: contact }));
  }

  async getCompany(externalId: string) {
    const data = await this.request(`/organizations/${encodeURIComponent(externalId)}`) as { organization?: unknown };
    if (!data.organization) return null;
    const company = apolloCompanySchema.parse(data.organization);
    return { externalId: company.id, name: company.name, website: company.website_url ?? undefined, industry: company.industry ?? undefined, country: company.country ?? undefined, raw: company };
  }

  async getContact(externalId: string) {
    const data = await this.request("/people/match", { id: externalId, reveal_personal_emails: false }) as { person?: unknown };
    if (!data.person) return null;
    const contact = apolloContactSchema.parse(data.person);
    return { externalId: contact.id, firstName: contact.first_name ?? undefined, lastName: contact.last_name ?? undefined, title: contact.title ?? undefined, email: contact.email ?? undefined, companyExternalId: contact.organization_id ?? undefined, raw: contact };
  }

  async healthCheck() {
    try { await this.searchCompanies({ query: "OpenAI", pageSize: 1 }); return { ok: true }; }
    catch (error) { return { ok: false, detail: error instanceof Error ? error.message : "Apollo health check failed" }; }
  }
}

export class ManualLeadProvider implements LeadProvider {
  name = "manual";
  constructor(private companies: ProviderCompany[] = [], private contacts: ProviderContact[] = []) {}
  async searchCompanies(input: CompanySearch) { return this.companies.filter((item) => !input.query || item.name.toLowerCase().includes(input.query.toLowerCase())); }
  async findContacts(input: ContactSearch) { return this.contacts.filter((item) => !input.companyId || item.companyExternalId === input.companyId); }
  async getCompany(externalId: string) { return this.companies.find((item) => item.externalId === externalId) ?? null; }
  async getContact(externalId: string) { return this.contacts.find((item) => item.externalId === externalId) ?? null; }
  async healthCheck() { return { ok: true }; }
}

export class FakeLeadProvider extends ManualLeadProvider {
  name = "fake";
  constructor() {
    super(
      [{ externalId: "fake-company-1", name: "Northstar Stays", website: "https://example.com", industry: "Hospitality", country: "India" }],
      [{ externalId: "fake-contact-1", firstName: "Aarav", lastName: "Mehta", title: "Founder", email: "aarav@example.com", companyExternalId: "fake-company-1" }],
    );
  }
}

export function getLeadProvider(name?: string): LeadProvider {
  const env = getEnv();
  if (name === "apollo" || (!name && !env.DEMO_MODE)) return new ApolloLeadProvider();
  if (name === "manual") return new ManualLeadProvider();
  return new FakeLeadProvider();
}
