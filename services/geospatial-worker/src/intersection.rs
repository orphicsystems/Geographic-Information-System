//! Explicit local lon/lat linear topology, using exact i128 lattice predicates.
//! No geodesic, projection, survey tolerance or vertical transformation is implied.
use serde_json::{json,Value};
use std::collections::BTreeSet;
type P=(i64,i64);
type Ring=Vec<P>;
type Polygon=Vec<Ring>;
const SCALE:i64=10_000_000;
const TURN:i64=360*SCALE;
fn exact(v:&Value,keys:&[&str])->Result<(),String>{
 let o=v.as_object().ok_or("intersection-object-required")?;
 if o.len()!=keys.len()||o.keys().any(|k|!keys.contains(&k.as_str())){return Err("intersection-fields".into());}Ok(())
}
fn point(v:&Value,anchor:i64)->Result<P,String>{
 let c=super::coordinate(v)?;
 if c.y.abs()>=85.0{return Err("intersection-polar-profile-unsupported".into());}
 let q=|n:f64|->Result<i64,String>{let n=n*SCALE as f64;let r=n.round();if (n-r).abs()>0.00001{return Err("intersection-coordinate-off-e7-grid".into());}Ok(r as i64)};
 let mut x=q(c.x)?;let y=q(c.y)?;
 while x-anchor>TURN/2{x-=TURN;}while x-anchor< -TURN/2{x+=TURN;}
 if (x-anchor).abs()==TURN/2{return Err("intersection-ambiguous-longitude-branch".into());}Ok((x,y))
}
fn cross(a:P,b:P,c:P)->i128{(b.0-a.0) as i128*(c.1-a.1) as i128-(b.1-a.1) as i128*(c.0-a.0) as i128}
fn on(a:P,b:P,p:P)->bool{cross(a,b,p)==0&&p.0>=a.0.min(b.0)&&p.0<=a.0.max(b.0)&&p.1>=a.1.min(b.1)&&p.1<=a.1.max(b.1)}
fn contact(a:P,b:P,c:P,d:P)->bool{
 let (ab_c,ab_d,cd_a,cd_b)=(cross(a,b,c),cross(a,b,d),cross(c,d,a),cross(c,d,b));
 (ab_c==0&&on(a,b,c))||(ab_d==0&&on(a,b,d))||(cd_a==0&&on(c,d,a))||(cd_b==0&&on(c,d,b))||
 (ab_c.signum()*ab_d.signum()<0&&cd_a.signum()*cd_b.signum()<0)
}
// -1 outside, 0 boundary, 1 inside. Division-free winding number.
fn in_ring(p:P,r:&Ring)->i32{
 let mut winding=0;
 for e in r.windows(2){let(a,b)=(e[0],e[1]);if on(a,b,p){return 0;}if a.1<=p.1&&b.1>p.1&&cross(a,b,p)>0{winding+=1;}else if a.1>p.1&&b.1<=p.1&&cross(a,b,p)<0{winding-=1;}}
 if winding==0{-1}else{1}
}
fn in_region(p:P,r:&Polygon)->bool{
 let outer=in_ring(p,&r[0]);if outer==0{return true;}if outer<0{return false;}
 for hole in &r[1..]{match in_ring(p,hole){0=>return true,1=>return false,_=>{}}}true
}
fn ring(v:&Value,anchor:i64)->Result<Ring,String>{
 let a=v.as_array().ok_or("intersection-ring-array")?;if a.len()<4||a.len()>257{return Err("intersection-ring-count".into());}
 let r=a.iter().map(|v|point(v,anchor)).collect::<Result<Ring,_>>()?;
 if r.first()!=r.last(){return Err("intersection-ring-not-closed".into());}
 let n=r.len()-1;
 if r[..n].iter().copied().collect::<BTreeSet<_>>().len()!=n{return Err("intersection-repeated-ring-vertex".into());}
 let area:i128=r.windows(2).map(|e|e[0].0 as i128*e[1].1 as i128-e[1].0 as i128*e[0].1 as i128).sum();
 if area==0{return Err("intersection-degenerate-ring".into());}
 for i in 0..n{
  let (a,b,c)=(r[(i+n-1)%n],r[i],r[(i+1)%n]);
  if on(a,b,c)||on(b,c,a){return Err("intersection-overlapping-adjacent-edges".into());}
  for j in i+1..n{if j==i+1||(i==0&&j==n-1){continue;}if contact(r[i],r[i+1],r[j],r[j+1]){return Err("intersection-self-crossing-ring".into());}}
 }
 Ok(r)
}
fn polygon(v:&Value,anchor:i64)->Result<Polygon,String>{
 exact(v,&["type","coordinates"])?;if v["type"]!="Polygon"{return Err("intersection-polygon-required".into());}
 let a=v["coordinates"].as_array().ok_or("intersection-rings-required")?;
 if a.is_empty()||a.len()>16{return Err("intersection-ring-limit".into());}
 let rings=a.iter().map(|v|ring(v,anchor)).collect::<Result<Polygon,_>>()?;
 if rings.iter().map(Vec::len).sum::<usize>()>512{return Err("intersection-polygon-vertex-limit".into());}
 for i in 1..rings.len(){
  if in_ring(rings[i][0],&rings[0])!=1{return Err("intersection-hole-outside-exterior".into());}
  for j in 0..i{
   for a in rings[i].windows(2){for b in rings[j].windows(2){if contact(a[0],a[1],b[0],b[1]){return Err("intersection-rings-touch-or-cross".into());}}}
   if j>0&&(in_ring(rings[i][0],&rings[j])>=0||in_ring(rings[j][0],&rings[i])>=0){return Err("intersection-nested-or-overlapping-holes".into());}
  }
 }
 Ok(rings)
}
fn route(v:&Value,anchor:i64)->Result<Vec<P>,String>{
 exact(v,&["type","coordinates"])?;if v["type"]!="LineString"{return Err("intersection-linestring-required".into());}
 let a=v["coordinates"].as_array().ok_or("intersection-route-coordinates")?;
 if a.len()<2||a.len()>512{return Err("intersection-route-vertex-limit".into());}
 let r=a.iter().map(|v|point(v,anchor)).collect::<Result<Vec<_>,_>>()?;
 if r.windows(2).any(|e|e[0]==e[1]){return Err("intersection-zero-length-route-edge".into());}Ok(r)
}
fn extent(points:&[P])->Result<(),String>{
 let(min_x,max_x,min_y,max_y)=points.iter().fold((i64::MAX,i64::MIN,i64::MAX,i64::MIN),|(lx,hx,ly,hy),p|(lx.min(p.0),hx.max(p.0),ly.min(p.1),hy.max(p.1)));
 if max_x-min_x>20*SCALE||max_y-min_y>20*SCALE{return Err("intersection-local-extent-limit-20-degrees".into());}Ok(())
}
pub fn run(p:&Value,regions:bool)->Result<Value,String>{
 let (left,right)=if regions{("leftRegion","rightRegion")}else{("route","region")};
 exact(p,&[left,right,"geometryModel","units","boundary","longitudeWrap"])?;
 if p["geometryModel"]!="wls:lonlat-linear-e7.v1"||p["units"]!="degree"||p["boundary"]!="inclusive"||p["longitudeWrap"]!="shortest-about-region-origin"{return Err("intersection-explicit-model-units-boundary-wrap-required".into());}
 let origin=&p[right]["coordinates"][0][0];let c=super::coordinate(origin)?;let anchor=(c.x*SCALE as f64).round() as i64;
 let b=polygon(&p[right],anchor)?;
 let mut witnesses=Vec::new();let mut hits=0;let mut witness=|v:Value|{hits+=1;if witnesses.len()<64{witnesses.push(v);}};
 if regions{
  let a=polygon(&p[left],anchor)?;
  extent(&a.iter().chain(b.iter()).flatten().copied().collect::<Vec<_>>())?;
  for (i,ring_a) in a.iter().enumerate(){for (j,ring_b) in b.iter().enumerate(){for (ai,ae) in ring_a.windows(2).enumerate(){for (bi,be) in ring_b.windows(2).enumerate(){if contact(ae[0],ae[1],be[0],be[1]){witness(json!({"kind":"boundary-contact","leftRing":i,"leftSegment":ai,"rightRing":j,"rightSegment":bi}));}}}}}
  if in_region(a[0][0],&b){witness(json!({"kind":"left-exterior-vertex-in-right","vertex":0}));}
  if in_region(b[0][0],&a){witness(json!({"kind":"right-exterior-vertex-in-left","vertex":0}));}
 }else{
  let a=route(&p[left],anchor)?;let mut points=a.clone();points.extend(b.iter().flatten().copied());extent(&points)?;
  for (i,e) in a.windows(2).enumerate(){
   if in_region(e[0],&b)||in_region(e[1],&b){witness(json!({"kind":"route-segment-endpoint-in-region","routeSegment":i}));}
   for (ri,r) in b.iter().enumerate(){for (si,s) in r.windows(2).enumerate(){if contact(e[0],e[1],s[0],s[1]){witness(json!({"kind":"boundary-contact","routeSegment":i,"regionRing":ri,"regionSegment":si}));}}}
  }
 }
 Ok(json!({"intersects":hits>0,"witnesses":witnesses,"witnessCount":hits,"witnessesTruncated":hits>64,"geometryModel":"wls:lonlat-linear-e7.v1","units":"degree","boundary":"inclusive","longitudeWrap":"shortest-about-region-origin","unwrapOriginLongitude":c.x,
  "coordinateGridDegrees":0.0000001,"predicateArithmetic":"exact i128 orientation on accepted integer lattice","transformation":null,
  "limitations":["Local linear longitude/latitude topology only; no great-circle edge, area, length, vertical or survey-accuracy claim.","Both extents must fit a 20-degree window and latitude strictly between -85 and 85; unsupported geometry refuses.","Grid acceptance tolerance is 1e-12 degree for binary64 representation, not source measurement uncertainty."]}))
}
#[cfg(test)]mod tests{
 use super::*;
 fn square(x:f64,y:f64,s:f64)->Value{json!({"type":"Polygon","coordinates":[[[x,y],[x+s,y],[x+s,y+s],[x,y+s],[x,y]]]})}
 fn p(route:Value,region:Value)->Value{json!({"route":route,"region":region,"geometryModel":"wls:lonlat-linear-e7.v1","units":"degree","boundary":"inclusive","longitudeWrap":"shortest-about-region-origin"})}
 fn line(a:P,b:P)->Value{json!({"type":"LineString","coordinates":[[a.0,a.1],[b.0,b.1]]})}
 #[test]fn crossing_touch_inside_outside_and_hole(){
  let mut region=square(0.,0.,10.);region["coordinates"].as_array_mut().unwrap().push(json!([[2,2],[4,2],[4,4],[2,4],[2,2]]));
  for (a,b,expected) in [((-1,5),(11,5),true),((-1,0),(0,0),true),((1,1),(1,2),true),((2,3),(3,3),true),((3,3),(3,4),true),((3,3),(3,3),false),((3,3),(3,2),true),((11,1),(12,1),false)]{
   let r=run(&p(line(a,b),region.clone()),false);if a==b{assert!(r.is_err());}else{assert_eq!(r.unwrap()["intersects"],expected);}
  }
  assert_eq!(run(&p(json!({"type":"LineString","coordinates":[[2.5,2.5],[3.5,3.5]]}),region),false).unwrap()["intersects"],false);
 }
 #[test]fn dateline_branch_and_units(){
  let region=json!({"type":"Polygon","coordinates":[[[179,-1],[-179,-1],[-179,1],[179,1],[179,-1]]]});
  let req=p(json!({"type":"LineString","coordinates":[[178,0],[-178,0]]}),region);
  assert_eq!(run(&req,false).unwrap()["intersects"],true);
  let mut bad=req.clone();bad["units"]=json!("metre");assert!(run(&bad,false).is_err());
  bad=req;bad["route"]=line((0,0),(1,0));assert!(run(&bad,false).is_err());
 }
 #[test]fn refuses_invalid_polar_degenerate_self_crossing_and_off_grid(){
  let route=line((-1,1),(3,1));
  for region in [square(0.,85.,1.),square(0.,0.,0.),json!({"type":"Polygon","coordinates":[[[0,0],[2,2],[0,2],[2,0],[0,0]]]}),square(0.00000001,0.,1.)]{assert!(run(&p(route.clone(),region),false).is_err());}
  let mut r=square(0.,0.,4.);r["coordinates"].as_array_mut().unwrap().push(square(3.,3.,2.)["coordinates"][0].clone());assert!(run(&p(route,r),false).is_err());
 }
 #[test]fn polygon_symmetry_holes_and_winding(){
  let a=square(0.,0.,4.);let b=square(3.,3.,3.);let mut r=p(Value::Null,Value::Null);r.as_object_mut().unwrap().remove("route");r.as_object_mut().unwrap().remove("region");
  for (a,b,expected) in [(a.clone(),b.clone(),true),(b,a,true),(square(0.,0.,1.),square(2.,2.,1.),false)]{r["leftRegion"]=a;r["rightRegion"]=b;let yes=run(&r,true).unwrap()["intersects"].clone();assert_eq!(yes,expected);r["leftRegion"]["coordinates"][0].as_array_mut().unwrap().reverse();assert_eq!(run(&r,true).unwrap()["intersects"],yes);}
  let mut outer=square(0.,0.,10.);outer["coordinates"].as_array_mut().unwrap().push(square(2.,2.,4.)["coordinates"][0].clone());r["leftRegion"]=outer;r["rightRegion"]=square(3.,3.,1.);assert_eq!(run(&r,true).unwrap()["intersects"],false);
 }
}
