//! Read-only reported fields and explicit predecessor comparisons.
use serde_json::Value;
pub fn fields(product:&str)->&'static [&'static str]{
 match product{
  "materials"=>&["material","classification","region","period","value","unit","identity"],
  "procurement"=>&["providerId","procedureId","lotId","versionId","language","status","specification","deadline","changedNoticeIdentifier","changeReasonCode","revisionDecisionRefs","sourceAvailableAt"],
  _=>&["direction","modes","routeNodes","eventAt","receivedAt","effectiveFrom","effectiveTo","effectiveEndKind"]
 }
}
pub fn reported(row:&Value,key:&str)->String{
 let value=if row[key].is_null(){match key{"versionId"=>&row["noticeVersion"],"language"=>&row["originalLanguage"],_=>&row[key]}}else{&row[key]};
 match value{Value::Null=>"Unknown".into(),Value::String(v)=>v.clone(),v=>v.to_string()}
}
pub fn predecessor<'a>(old:&'a Value,current:&Value)->Option<&'a Value>{
 let id=current["supersedes"].as_str().or_else(||current["id"].as_str())?;
 old["rows"].as_array()?.iter().find(|r|r["id"].as_str()==Some(id))
}
#[cfg(test)]mod tests{
 use super::*;use serde_json::json;
 #[test]fn preserves_exact_strings_and_missing_fields(){let row=json!({"value":"9007199254740993","specification":"Originalų tekstą"});assert_eq!(reported(&row,"value"),"9007199254740993");assert_eq!(reported(&row,"deadline"),"Unknown");assert_eq!(reported(&row,"specification"),"Originalų tekstą");}
 #[test]fn names_do_not_create_revision_identity(){let old=json!({"rows":[{"id":"v:1","summary":"same name"}]});let mut next=json!({"id":"v:2","summary":"same name"});assert!(predecessor(&old,&next).is_none());next["supersedes"]=json!("v:1");assert_eq!(predecessor(&old,&next).unwrap()["id"],"v:1");}
 #[test]fn ted_source_names_preserve_version_and_original_language(){let row=json!({"noticeVersion":"03","originalLanguage":"FRA"});assert_eq!(reported(&row,"versionId"),"03");assert_eq!(reported(&row,"language"),"FRA");}
}
