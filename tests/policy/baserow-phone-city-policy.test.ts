import {readFileSync} from "node:fs";
import {expect,test} from "vitest";
import {COMPANY_MATCH_POLICY,matchBaserowCompany,type CompanyCandidate,type CompanyMatchInput} from "@/lib/baserow/matching";
import {readCompanyIdentifiers} from "@/lib/calcom/company";
const scope={orgId:"fixture",origin:"https://fixture.example",databaseId:263,tableId:847,mappingVersion:1};
// This contract is copied with the implementation and contains only synthetic inputs.
const contract=JSON.parse(readFileSync("tests/fixtures/baserow-phone-city-cases.json","utf8")) as {cases:{id:string;category:string;scenario:string;expected:string;input?:CompanyMatchInput;candidates?:{id:number;name:string;companyPhone:string|null;city:string|null;region:string|null;country:string|null;archived:boolean}[]}[]};
for(const c of contract.cases.filter(c=>c.category==="matching"&&c.input))test(`${COMPANY_MATCH_POLICY} ${c.id}: ${c.scenario}`,()=>{
 const rows:CompanyCandidate[]=c.candidates!.map(r=>({id:r.id,name:r.name,phones:r.companyPhone?[r.companyPhone]:[],city:r.city,region:r.region,country:r.country,companyEmails:[],archived:r.archived}));
 const result=matchBaserowCompany(c.input!,{scope,observedAt:1000,expiresAt:61000,complete:true,sourceCount:rows.length,candidates:rows,companyEmailSourceAvailable:false},scope,1001);
 expect(result.status).toBe(c.expected);
 if(c.id==="M09"||c.id==="M16")expect(result).toMatchObject({status:"linked",method:"company_phone_city",candidateId:101});
});
test("invalid optional email cannot erase a valid business phone or city",()=>{
 expect(readCompanyIdentifiers({companyPhone:"+12025550123",companyCity:"Austin",companyEmail:"bad"})).toEqual({companyPhone:"+12025550123",companyCity:"Austin",companyEmail:null,issues:{companyEmail:"invalid"}});
});
test("company location aliases are explicit and contact locations are ignored",()=>{
 expect(readCompanyIdentifiers({city:"Personal city",phone:"+12025550123",country:"US"})).toEqual({});
 expect(readCompanyIdentifiers({company_city:{value:" Austin "},company_state:"TX",company_country:"us"})).toEqual({companyCity:"Austin",companyRegion:"TX",companyCountry:"US"});
});
test("invalid company country and conflicting phone aliases are isolated",()=>{
 expect(readCompanyIdentifiers({companyPhone:"+12025550123",company_phone:"+12025550124",companyCountry:"United States",companyEmail:"info@example.test"})).toEqual({companyPhone:null,companyCountry:null,companyEmail:"info@example.test",issues:{companyPhone:"conflicting",companyCountry:"invalid"}});
});
