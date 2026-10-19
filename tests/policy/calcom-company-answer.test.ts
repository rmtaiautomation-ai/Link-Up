import {expect,test} from "vitest";
import {readCompanyAnswer} from "@/lib/calcom/company";
test.each(["company","company_name","companyName","Company","Company Name","company-name","company_name_or_organization"])("supports configured company field %s",key=>{
  expect(readCompanyAnswer({[key]:{label:"Company",value:" NEW TIME LLC "}})).toEqual({ok:true,company:"NEW TIME LLC"});
});
test("supports response and recognized custom-field labels",()=>{
  expect(readCompanyAnswer({custom:{label:"Company Name",response:"Modern Company"}})).toEqual({ok:true,company:"Modern Company"});
});
test("unrelated company-size and website answers do not rename the CRM company",()=>{
  expect(readCompanyAnswer({size:{label:"Company Size",value:"10"},website:{label:"Company Website",value:"https://example.com"}})).toEqual({ok:true,company:null});
});
test.each([undefined,null,{}, {company:""}, {company:"   "}, {company:{value:null}}])("absent or empty answer %j preserves the profile",value=>{
  expect(readCompanyAnswer(value)).toEqual({ok:true,company:null});
});
test.each([{company:12},{company:[]},{company:{value:{text:"Wrong"}}},{company:"a".repeat(301)},{company:"bad\nname"},[],"invalid"])("malformed answer %j is rejected",value=>{
  expect(readCompanyAnswer(value).ok).toBe(false);
});
test("conflicting aliases fail instead of choosing an arbitrary company",()=>{
  expect(readCompanyAnswer({company:"First",company_name:"Second"}).ok).toBe(false);
});
