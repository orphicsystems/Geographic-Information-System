//! Presentation preparation only: never changes retained rows, clocks or selection.
use serde_json::Value;
use std::cmp::Ordering;
use crate::view::text;
#[derive(Clone,Copy,Debug,Default,PartialEq,Eq)]
pub enum Sort {#[default] Record,Status,Usable,ReceiptAge}
impl Sort{pub const ALL:[(Self,&'static str);4]=[(Self::Record,"Record / version"),(Self::Status,"Status"),(Self::Usable,"Usable UTC"),(Self::ReceiptAge,"Receipt age")];}
/// Exact UTC seconds or milliseconds; no timezone guessing or unknown-clock fill.
pub fn utc_millis(t:&str)->Option<i64>{
 if !t.is_ascii(){return None;}
 let (whole,fraction)=match t.len(){20=>(t.to_owned(),0),24 if t.as_bytes()[19]==b'.'&&t.ends_with('Z')&&t.as_bytes()[20..23].iter().all(u8::is_ascii_digit)=>(t[..19].to_owned()+"Z",t[20..23].parse::<i64>().ok()?),_=>return None};
 if !crate::map_contract::valid_time(&whole){return None;}
 let n=|a,z|whole[a..z].parse::<i64>().ok();let year=n(0,4)?;let month=n(5,7)? as usize;let day=n(8,10)?;
 let previous=year-1;let leap=year%4==0&&(year%100!=0||year%400==0);
 let before_month=[0,31,59,90,120,151,181,212,243,273,304,334][month-1];
 let days=365*previous+previous/4-previous/100+previous/400+before_month+if leap&&month>2{1}else{0}+day-1;
 Some((days*86400+n(11,13)?*3600+n(14,16)?*60+n(17,19)?)*1000+fraction)
}
pub fn receipt_age(row:&Value,cutoff:&str)->Option<i64>{
 Some(utc_millis(cutoff)?-utc_millis(row["assertion"]["clocks"]["received"]["value"].as_str()?)?)
}
pub fn receipt_age_label(row:&Value,cutoff:&str)->String{
 match receipt_age(row,cutoff){None=>"unknown".into(),Some(n) if n<0=>"after cutoff".into(),Some(n)=>format!("{}h {}m {}s",n/3_600_000,n/60_000%60,n/1000%60)}
}
fn nonempty(s:&str)->Option<&str>{if s.is_empty()||s=="unknown"{None}else{Some(s)}}
fn ordered<T:Ord>(a:Option<T>,b:Option<T>,descending:bool)->Ordering{
 match(a,b){(Some(a),Some(b))=>if descending{b.cmp(&a)}else{a.cmp(&b)},(None,None)=>Ordering::Equal,(None,_)=>Ordering::Greater,(_,None)=>Ordering::Less}
}
pub fn row_order(rows:&[Value],sort:Sort,descending:bool,cutoff:&str)->Vec<usize>{
 let mut indices:Vec<_>=(0..rows.len()).collect();indices.sort_by(|&i,&j|{
  let(a,b)=(&rows[i],&rows[j]);let cmp=match sort{
   Sort::Record=>ordered(nonempty(text(a,"title")),nonempty(text(b,"title")),descending),
   Sort::Status=>ordered(nonempty(text(a,"status")),nonempty(text(b,"status")),descending),
   Sort::Usable=>ordered(a["availableAt"].as_str().and_then(utc_millis),b["availableAt"].as_str().and_then(utc_millis),descending),
   Sort::ReceiptAge=>ordered(receipt_age(a,cutoff).filter(|n|*n>=0),receipt_age(b,cutoff).filter(|n|*n>=0),descending)
  };cmp.then_with(||text(a,"id").cmp(text(b,"id")))
 });indices
}
#[cfg(test)]mod tests{
 use super::*;use serde_json::json;
 fn row(id:&str,title:&str,received:Value)->Value{json!({"id":id,"title":title,"status":"unknown","availableAt":"2026-10-19T01:08:00Z","assertion":{"clocks":{"received":{"value":received}}}})}
 #[test]fn receipt_age_uses_received_clock_and_real_calendar_without_fill(){
  assert_eq!(utc_millis("2000-03-01T00:00:00Z").unwrap()-utc_millis("2000-02-28T00:00:00Z").unwrap(),172800000);
  assert_eq!(utc_millis("1900-03-01T00:00:00Z").unwrap()-utc_millis("1900-02-28T00:00:00Z").unwrap(),86400000);
  assert_eq!(utc_millis("2026-10-19T01:08:00.125Z").unwrap()-utc_millis("2026-10-19T01:08:00Z").unwrap(),125);
  for invalid in ["1900-02-29T00:00:00Z","2026-10-19T01:08:00+00:00","0000-01-01T00:00:00Z","é000-01-01T00:00:00Z"]{assert!(utc_millis(invalid).is_none());}
  let mut r=row("a","A",json!("2026-10-19T01:07:00Z"));assert_eq!(receipt_age_label(&r,"2026-10-19T01:08:00Z"),"0h 1m 0s");assert_eq!(receipt_age_label(&r,"2026-10-18T00:00:00Z"),"after cutoff");r["assertion"]["clocks"]["received"]["value"]=Value::Null;assert_eq!(receipt_age_label(&r,"2026-10-19T01:08:00Z"),"unknown");
 }
 #[test]fn sorting_is_stable_by_domain_id_and_unknown_age_never_becomes_fresh(){
  let rows=vec![row("z","Same",json!("2026-10-19T01:06:00Z")),row("a","Same",Value::Null),row("c","C",json!("2026-10-19T01:07:00Z")),row("f","Future",json!("2026-10-20T00:00:00Z"))];let original=rows.clone();let cutoff="2026-10-19T01:08:00Z";
  assert_eq!(row_order(&rows,Sort::ReceiptAge,false,cutoff),vec![2,0,1,3]);assert_eq!(row_order(&rows,Sort::ReceiptAge,true,cutoff),vec![0,2,1,3]);assert_eq!(row_order(&rows,Sort::Record,false,cutoff),vec![2,3,1,0]);assert_eq!(rows,original);
 }
}
