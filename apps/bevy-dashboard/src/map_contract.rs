//! Preparation-only web/native semantic ingress. No browser or privileged bridge is activated.
use serde_json::Value;
use crate::codec;
fn keys<'a>(v:&'a Value,names:&[&str])->Result<&'a serde_json::Map<String,Value>,String>{
 let o=v.as_object().ok_or("map object")?;if o.len()!=names.len()||names.iter().any(|n|!o.contains_key(*n)){return Err("map fields".into());}Ok(o)
}
fn text(v:&Value)->Result<&str,String>{let s=v.as_str().ok_or("map text")?;if s.trim().is_empty()||s.len()>256{return Err("map text limit".into());}Ok(s)}
pub fn valid_time(t:&str)->bool{
 if t.len()!=20{return false;}let b=t.as_bytes();
 if b[4]!=b'-'||b[7]!=b'-'||b[10]!=b'T'||b[13]!=b':'||b[16]!=b':'||b[19]!=b'Z'{return false;}
 for (i,c) in b.iter().enumerate(){if ![4,7,10,13,16,19].contains(&i)&&!c.is_ascii_digit(){return false;}}
 let n=|a:usize,z:usize|t[a..z].parse::<u32>().unwrap_or(0);let y=n(0,4);let m=n(5,7);let d=n(8,10);
 if y==0||!(1..=12).contains(&m)||n(11,13)>23||n(14,16)>59||n(17,19)>59{return false;}
 let leap=y%4==0&&(y%100!=0||y%400==0);let days=match m{2=>if leap{29}else{28},4|6|9|11=>30,_=>31};d>=1&&d<=days
}
pub fn valid_precise_time(t:&str)->bool{
 if valid_time(t){return true;}
 if t.len()!=24||!t.is_ascii(){return false;}
 let b=t.as_bytes();
 b[19]==b'.'&&b[23]==b'Z'&&b[20..23].iter().all(u8::is_ascii_digit)&&valid_time(&format!("{}Z",&t[..19]))
}
pub fn event(raw:&str)->Result<Value,String>{
 let e=codec::parse(raw)?;keys(&e,&["schema","requestId","session","generation","capability","origin","action","payload"])?;
 if !matches!(e["schema"].as_str(),Some("wls.map-event.v1"|"wls.map-layer-event.v1"|"wls.map-time-event.v1"))||e["capability"]!="view"||!matches!(text(&e["origin"])? ,"native"|"web"|"restore"){return Err("map version or capability".into());}
 if (e["schema"]=="wls.map-layer-event.v1")!=(e["action"]=="layer-presentation"){return Err("map profile action".into());}
 if e["schema"]=="wls.map-time-event.v1"&&e["action"]!="set-cutoff"{return Err("map profile action".into());}
 text(&e["requestId"])?;text(&e["session"])?;
 let g=e["generation"].as_f64().ok_or("generation number")?;if g<0.||g>9007199254740991.||g.fract()!=0.{return Err("generation integer".into());}
 let p=&e["payload"];
 match text(&e["action"])? {
  "select"=>{keys(p,&["domainId","projectionId"])?;text(&p["projectionId"])?;if !p["domainId"].is_null(){text(&p["domainId"])?;}},
  "set-cutoff"=>{keys(p,&["cutoff","mode"])?;let t=text(&p["cutoff"])?;let valid=if e["schema"]=="wls.map-time-event.v1"{valid_precise_time(t)}else{valid_time(t)};if !valid||p["mode"]!="system-available-as-of"{return Err("time mode".into());}},
  "camera"=>{keys(p,&["longitude","latitude","zoom"])?;let lon=p["longitude"].as_f64().ok_or("longitude number")?;let lat=p["latitude"].as_f64().ok_or("latitude number")?;let z=p["zoom"].as_f64().ok_or("zoom number")?;if !(-180.0..=180.0).contains(&lon)||!(-90.0..=90.0).contains(&lat)||!(0.0..=22.0).contains(&z){return Err("camera bounds".into());}},
  "layer-presentation"=>{
   keys(p,&["projectionId","layers"])?;text(&p["projectionId"])?;
   let layers=p["layers"].as_array().ok_or("layer presentation array")?;
   if layers.len()!=2{return Err("layer presentation budget".into());}
   let mut ids=std::collections::BTreeSet::new();let mut orders=std::collections::BTreeSet::new();
   for layer in layers{
    keys(layer,&["id","visible","opacity","order"])?;
    let id=text(&layer["id"])?;let opacity=layer["opacity"].as_f64().ok_or("layer opacity")?;
    let order=layer["order"].as_f64().ok_or("layer order")?;
    if !matches!(id,"records"|"previous")||!ids.insert(id)||!layer["visible"].is_boolean()||!(0.0..=1.0).contains(&opacity)
      ||(order!=0.&&order!=1.)||!orders.insert(order as u8){return Err("layer presentation fields".into());}
   }
  },
  _=>return Err("unregistered map action".into())
 }
 Ok(e)
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn map_vectors_share_existing_canonical_policy(){let v:Value=serde_json::from_str(include_str!("../../../fixtures/map-workbench/events.json")).unwrap();for c in v.as_array().unwrap(){let result=event(c["raw"].as_str().unwrap());assert_eq!(result.is_ok(),c["valid"].as_bool().unwrap(),"{}",c["name"]);if let Ok(value)=result{assert_eq!(codec::digest(&value).unwrap(),c["digest"].as_str().unwrap());}}}
}
