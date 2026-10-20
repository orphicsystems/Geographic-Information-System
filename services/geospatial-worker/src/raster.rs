//! Strict WLS binding for the unchanged RustGIS COG layout/tile implementation.
//! Supports retained tiled, north-up EPSG:4326 TIFF bytes; unsupported CRS,
//! strip/rotated images and missing ranges refuse without whole-image fallback.
use serde_json::{Value,json};
use sha2::{Digest,Sha256};
#[derive(Debug)]pub enum DataError{Format(String)}
impl std::fmt::Display for DataError{fn fmt(&self,f:&mut std::fmt::Formatter<'_>)->std::fmt::Result{match self{Self::Format(s)=>write!(f,"{s}")}}}
pub type Result<T>=std::result::Result<T,DataError>;
#[derive(Clone,Copy,Debug,PartialEq)]pub enum Crs{LonLat}
#[derive(Clone,Copy,Debug)]pub enum ColorHint{Gray,GrayAlpha,Rgb{alpha:bool}}
#[derive(Clone,Copy,Debug,serde::Serialize)]pub struct GeoTransform{pub origin_x:f64,pub origin_y:f64,pub pixel_width:f64,pub pixel_height:f64}
#[allow(dead_code)]
#[path="../../../adapters/vendor/rustgis-cog/cog.rs"]pub mod cog;
pub mod geotiff{
 use super::*;use std::io::{Read,Seek};use tiff::{decoder::{Decoder,DecodingResult},tags::Tag};
 pub fn reader<R:Read+Seek>(r:R)->std::io::Result<R>{Ok(r)}
 pub fn read_chunk<R:Read+Seek>(d:&mut Decoder<R>,index:u32)->Result<DecodingResult>{d.read_chunk(index).map_err(|e|DataError::Format(e.to_string()))}
 pub fn cog_geo<R:Read+Seek>(d:&mut Decoder<R>)->Result<Option<(Crs,GeoTransform,Option<f64>)>>{
  let err=|m:&str|DataError::Format(m.into());
  if d.find_tag(Tag::ModelTransformationTag).map_err(|_|err("TIFF transform tag"))?.is_some(){return Ok(None);}
  let keys=d.find_tag_unsigned_vec::<u16>(Tag::GeoKeyDirectoryTag).map_err(|_|err("TIFF geokeys"))?.ok_or_else(||err("explicit-geokeys-required"))?;
  if keys.len()<4||keys.len()>4096||usize::from(keys[3])*4+4!=keys.len(){return Err(err("geokey-directory-shape"));}
  let key=|id:u16|keys[4..].chunks_exact(4).find(|v|v[0]==id&&v[1]==0&&v[2]==1).map(|v|v[3]);
  if key(1024)!=Some(2)||key(2048)!=Some(4326){return Err(err("only-explicit-geographic-epsg4326-qualified"));}
  let raster_type=key(1025).unwrap_or(1);if ![1,2].contains(&raster_type){return Err(err("unknown-raster-type"));}
  let scale=d.find_tag(Tag::ModelPixelScaleTag).map_err(|_|err("pixel-scale"))?.ok_or_else(||err("pixel-scale-required"))?.into_f64_vec().map_err(|_|err("pixel-scale-type"))?;
  let tie=d.find_tag(Tag::ModelTiepointTag).map_err(|_|err("tiepoint"))?.ok_or_else(||err("tiepoint-required"))?.into_f64_vec().map_err(|_|err("tiepoint-type"))?;
  if scale.len()!=3||tie.len()!=6||scale.iter().chain(tie.iter()).any(|v|!v.is_finite())||scale[0]<=0.0||scale[1]<=0.0{return Err(err("finite-north-up-single-tiepoint-required"));}
  let mut gt=GeoTransform{origin_x:tie[3]-tie[0]*scale[0],origin_y:tie[4]+tie[1]*scale[1],pixel_width:scale[0],pixel_height:-scale[1]};
  if raster_type==2{gt.origin_x-=gt.pixel_width/2.0;gt.origin_y-=gt.pixel_height/2.0;}
  let nodata=d.find_tag(Tag::GdalNodata).map_err(|_|err("nodata-tag"))?.map(|v|v.into_string().map_err(|_|err("nodata-type"))).transpose()?.map(|s|s.trim_matches(|c:char|c=='\0'||c.is_whitespace()).parse::<f64>().map_err(|_|err("nodata-value"))).transpose()?;
  Ok(Some((Crs::LonLat,gt,nodata)))
 }
 #[cfg(test)]pub mod tests_support{
  use std::io::Cursor;use tiff::{encoder::{TiffEncoder,colortype},tags::Tag};
  fn make(matrix:Option<[f64;16]>)->Vec<u8>{let mut c=Cursor::new(Vec::new());{let mut e=TiffEncoder::new(&mut c).unwrap();let mut image=e.new_image::<colortype::Gray8>(4,4).unwrap();
   image.encoder().write_tag(Tag::GeoKeyDirectoryTag,&[1u16,1,0,2,1024,0,1,2,2048,0,1,4326][..]).unwrap();
   image.encoder().write_tag(Tag::ModelPixelScaleTag,&[0.25f64,0.25,0.0][..]).unwrap();image.encoder().write_tag(Tag::ModelTiepointTag,&[0.0f64,0.0,0.0,0.0,1.0,0.0][..]).unwrap();
   if let Some(m)=matrix{image.encoder().write_tag(Tag::ModelTransformationTag,&m[..]).unwrap();}image.write_data(&[1u8;16]).unwrap();}c.into_inner()}
  pub fn strip_tiff()->Vec<u8>{make(None)}pub fn matrix_tiff(m:[f64;16],_:bool)->Vec<u8>{make(Some(m))}
 }
}
pub fn read_window(p:&Value)->std::result::Result<Value,String>{
 let hex=p["bytesHex"].as_str().ok_or("retained-tiff-bytes-required")?;
 if hex.len()>786432||hex.len()%2!=0||!hex.bytes().all(|b|b.is_ascii_hexdigit()){return Err("retained-tiff-byte-limit-or-hex".into());}
 let bytes=(0..hex.len()).step_by(2).map(|i|u8::from_str_radix(&hex[i..i+2],16).map_err(|_|"tiff-hex".to_owned())).collect::<std::result::Result<Vec<_>,_>>()?;
 let sparse=cog::Sparse::default().with_len(bytes.len() as u64).with(0,bytes.clone());
 let layout=match cog::layout(&sparse).map_err(|e|e.to_string())?{cog::Parse::Done(l)=>l,cog::Parse::Need(_,_)=>return Err("missing-retained-tiff-ranges".into()),cog::Parse::NotTiled(_)=>return Err("no-whole-raster-fallback".into())};
 let level=crate::codec::safe_u64(&p["level"]).ok_or("explicit-overview-level-required")? as usize;
 let l=layout.levels.get(level).ok_or("overview-not-present")?;
 let window=p["window"].as_array().ok_or("pixel-window-required")?;if window.len()!=4{return Err("window-shape".into());}
 let values=window.iter().map(|v|crate::codec::safe_u64(v).filter(|n|*n<=u32::MAX as u64).ok_or("integer-window".to_owned())).collect::<std::result::Result<Vec<_>,_>>()?;
 let(x,y,w,h)=(values[0] as u32,values[1] as u32,values[2] as u32,values[3] as u32);
 if w==0||h==0||w>256||h>256||u64::from(w)*u64::from(h)*layout.bands as u64>16384||layout.bands>4||x.checked_add(w).is_none_or(|v|v>l.width)||y.checked_add(h).is_none_or(|v|v>l.height){return Err("raster-window-budget-or-bounds".into());}
 if l.tile_width==0||l.tile_height==0||u64::from(l.tile_width)*u64::from(l.tile_height)*layout.bands as u64>262144{return Err("decoded-tile-budget".into());}
 let mut output=vec![vec![Value::Null;(w*h) as usize];layout.bands];let mut read_tiles=Vec::new();
 for ty in y/l.tile_height..=(y+h-1)/l.tile_height{for tx in x/l.tile_width..=(x+w-1)/l.tile_width{
  if read_tiles.len()>=16{return Err("tile-count-budget".into());}let index=ty.checked_mul(l.across()).and_then(|n|n.checked_add(tx)).ok_or("tile-index-overflow")?;
  let at=*l.offsets.get(index as usize).ok_or("tile-offset")? as usize;let count=*l.counts.get(index as usize).ok_or("tile-length")? as usize;
  let end=at.checked_add(count).filter(|v|*v<=bytes.len()).ok_or("tile-outside-retained-bytes")?;
  let bands=cog::decode_tile(&sparse,&layout,level,index,bytes[at..end].to_vec()).map_err(|e|e.to_string())?;
  for row in y.max(ty*l.tile_height)..(y+h).min(ty.saturating_add(1).saturating_mul(l.tile_height)){for col in x.max(tx*l.tile_width)..(x+w).min(tx.saturating_add(1).saturating_mul(l.tile_width)){
   let src=((row-ty*l.tile_height)*l.tile_width+(col-tx*l.tile_width)) as usize;let dst=((row-y)*w+(col-x)) as usize;
   for(band,out)in bands.iter().zip(output.iter_mut()){let v=band[src];if v.is_finite(){out[dst]=json!(v);}}
  }}read_tiles.push(index);
 }}
 let gt=layout.transform_of(l);let transform=GeoTransform{origin_x:gt.origin_x+f64::from(x)*gt.pixel_width,origin_y:gt.origin_y+f64::from(y)*gt.pixel_height,..gt};
 let east=transform.origin_x+f64::from(w)*transform.pixel_width;let south=transform.origin_y+f64::from(h)*transform.pixel_height;
 if !(-180.0..=180.0).contains(&transform.origin_x)||!(-180.0..=180.0).contains(&east)||!(-90.0..=90.0).contains(&transform.origin_y)||!(-90.0..=90.0).contains(&south){return Err("raster-extent-outside-declared-crs".into());}
 let color=match layout.color{ColorHint::Gray=>"gray",ColorHint::GrayAlpha=>"gray-alpha",ColorHint::Rgb{alpha:true}=>"rgba",ColorHint::Rgb{alpha:false}=>"rgb"};
 Ok(json!({"format":"retained-tiled-GeoTIFF","sourceDigest":format!("sha256:{:x}",Sha256::digest(&bytes)),"sourceDimensions":[layout.levels[0].width,layout.levels[0].height],"overviewLevel":level,"overviewDimensions":[l.width,l.height],"window":[x,y,w,h],"transform":transform,"bands":output,"nodata":"null pixels; no zero fill","nativeDataTypeLabel":layout.data_type,"valueEncoding":"RustGIS f32 samples serialized as JSON; not source numeric precision","colorHint":color,"decodedTileIndices":read_tiles,"nativeDecoder":"RustGIS cog::layout / cog::decode_tile, strict WLS TIFF binding","resolutionClaim":"Explicit selected overview resolution; no full-resolution or inferred datum claim"}))
}
#[cfg(test)]mod tests{use super::*;
 #[test]fn real_tiled_decode_window_and_resolution(){let bytes=cog::example(256,128);let hex=bytes.iter().map(|b|format!("{b:02x}")).collect::<String>();
  let p=json!({"bytesHex":hex,"level":0,"window":[127,127,2,2]});let result=read_window(&p).unwrap();assert_eq!(result["decodedTileIndices"].as_array().unwrap().len(),4);assert_eq!(result["bands"][0],json!([254.0,255.0,255.0,0.0]));
  let mut p=p;p["level"]=json!(1);p["window"]=json!([0,0,2,2]);let overview=read_window(&p).unwrap();assert_eq!(overview["overviewDimensions"],json!([128,128]));assert!((overview["transform"]["pixel_width"].as_f64().unwrap()-1.0/128.0).abs()<1e-12);
  p["window"]=json!([0,0,256,256]);assert!(read_window(&p).is_err());p["bytesHex"]=json!("GG");assert!(read_window(&p).is_err());
 }
}
