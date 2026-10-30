import { z } from "zod";

export const REVIEWED_BASEROW_ORIGIN = "https://baserow-robotshelper.freeddns.org";
export const BASEROW_DATABASE_ID = 263;
export const BASEROW_COMPANY_TABLE_ID = 847;
export const BASEROW_MAPPING_VERSION = 1;
export const COMPANY_FIELDS = {
  name: 8153, domain: 8154, industry: 8155, subIndustry: 8156, region: 8158, city: 8159,
  ownerFirst: 8160, ownerLast: 8161, researchEmail: 8162, phone: 8163, website: 8164,
  preparedSummary: 8180, researchNotes: 8181, personalization: 8182,
  archived: 8233, country: 8238, contacts: 8259, outreach: 8221, activities: 8208,
} as const;
export const TABLE_CONTRACTS = {
  companies: { tableId: 847, fields: [
    [8153,"Company Name","text"], [8154,"Website Domain","text"], [8155,"Industry","single_select"], [8156,"Sub-Industry","text"],
    [8158,"State","text"], [8159,"City","text"], [8160,"Owner First Name","text"], [8161,"Owner Last Name","text"],
    [8162,"Email","email"], [8163,"Phone","phone_number"], [8164,"Website","url"],
    [8180,"AI Summary","long_text"], [8181,"AI Notes","long_text"], [8182,"AI Personalization","long_text"],
    [8233,"Archived","boolean"], [8238,"Country","single_select"],
    [8259,"Contacts","link_row",852], [8221,"RHIE_Outreach","link_row",850], [8208,"RHIE_Activities","link_row",849],
  ] },
  contacts: { tableId: 852, fields: [
    [8246,"Name","text"], [8249,"First Name","text"], [8250,"Last Name","text"], [8251,"Title","text"],
    [8252,"Direct Email","email"], [8254,"Phone","text"], [8258,"RHIE_Companies","link_row",847],
    [8324,"Do Not Contact","boolean"], [8325,"Suppression Reason","single_select"],
  ] },
  outreach: { tableId: 850, fields: [
    [8212,"Offer","text"], [8213,"Email Sequence","text"], [8220,"Company","link_row",847],
    [8236,"Service Offer","link_row",848], [8241,"Status","single_select"], [8245,"RHIE_Companies","link_row",847],
    [8327,"Contact","link_row",852], [8329,"Offer Route","single_select"], [8330,"Recipient Email","email"],
    [8490,"Sent At","date"], [8492,"Send Status","single_select"],
  ] },
  activities: { tableId: 849, fields: [
    [8204,"Source","text"], [8202,"Date","date"], [8205,"Description","long_text"], [8206,"AI Notes","long_text"],
    [8207,"Company","link_row",847], [8240,"Activity Type","single_select"],
  ] },
} as const;
export type BaserowTable = keyof typeof TABLE_CONTRACTS;
export const fieldMetadata = z.array(z.object({ id: z.number().int().positive().safe(), name: z.string(), type: z.string(),
  link_row_table_id: z.number().int().positive().safe().nullish() })).max(1000);
export const linkedValues = z.array(z.object({ id: z.number().int().positive().safe() })).max(1000);
export const selectValue = z.object({ id: z.number().int().positive().safe(), value: z.string().max(500) }).nullable();
export const sourceText = z.string().max(100000).nullable();
