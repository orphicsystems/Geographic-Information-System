/**
 * Authored fixture generator, version 1; no downloaded imagery or source rights.
 * A classic little-endian, single-IFD, uncompressed Gray8 TIFF with explicit
 * EPSG:4326 / PixelIsArea tags. This is not a generic COG qualification fixture.
 * Pixel (x,y) is (x + 3*y) % 256, including storage outside an edge tile's image
 * extent. Its coordinates and samples make no claim about any physical place.
 */
const align=(value,unit)=>Math.ceil(value/unit)*unit;
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const sample=(x,y)=>(x+3*y)%256;

export function makeRetainedGray8Tiff({
 width=32,height=32,tileWidth=16,tileHeight=16,padTo=0,
 origin=[-80,45],scale=[0.01,0.01],
}={}){
 if(!integer(width,1,256)||!integer(height,1,256)
  ||!integer(tileWidth,16,64)||!integer(tileHeight,16,64)
  ||tileWidth%16!==0||tileHeight%16!==0
  ||!integer(padTo,0,32768)||!Array.isArray(origin)||origin.length!==2
  ||!Array.isArray(scale)||scale.length!==2
  ||!origin.every(Number.isFinite)||!scale.every(n=>Number.isFinite(n)&&n>0))
  throw Error('AUTHORED_TIFF_FIXTURE_ARGUMENTS');
 const across=Math.ceil(width/tileWidth),down=Math.ceil(height/tileHeight);
 const tileCount=across*down,tileBytes=tileWidth*tileHeight;
 if(tileCount>16)throw Error('AUTHORED_TIFF_FIXTURE_TILE_LIMIT');
 // [tag, TIFF type, scalar/array values]; every tag has one owned value range.
 const tags=[
  [256,4,[width]],[257,4,[height]],[258,3,[8]],[259,3,[1]],
  [262,3,[1]],[277,3,[1]],[322,4,[tileWidth]],[323,4,[tileHeight]],
  [324,4,Array(tileCount).fill(0)],[325,4,Array(tileCount).fill(tileBytes)],
  [339,3,[1]],[33550,12,[scale[0],scale[1],0]],
  [33922,12,[0,0,0,origin[0],origin[1],0]],
  [34735,3,[1,1,0,3,1024,0,1,2,1025,0,1,1,2048,0,1,4326]],
 ];
 const unit={3:2,4:4,12:8},ifd=8;
 let end=ifd+2+tags.length*12+4;
 const entries=tags.map(([tag,type,values],index)=>{
  const entry=ifd+2+index*12,size=values.length*unit[type];
  let valueOffset=entry+8;
  if(size>4){valueOffset=align(end,unit[type]);end=valueOffset+size;}
  return {tag,type,values,entry,valueOffset,size};
 });
 const tileStart=align(end,2);
 const offsets=entries.find(e=>e.tag===324).values;
 for(let i=0;i<tileCount;i++)offsets[i]=tileStart+i*tileBytes;
 const contentLength=tileStart+tileCount*tileBytes;
 if(contentLength>32768||(padTo!==0&&padTo<contentLength))
  throw Error('AUTHORED_TIFF_FIXTURE_BYTE_LIMIT');
 const bytes=Buffer.alloc(padTo||contentLength);
 bytes.write('II',0,'ascii');bytes.writeUInt16LE(42,2);bytes.writeUInt32LE(ifd,4);
 bytes.writeUInt16LE(entries.length,ifd);
 for(const e of entries){
  bytes.writeUInt16LE(e.tag,e.entry);bytes.writeUInt16LE(e.type,e.entry+2);
  bytes.writeUInt32LE(e.values.length,e.entry+4);
  if(e.size>4)bytes.writeUInt32LE(e.valueOffset,e.entry+8);
  for(let i=0;i<e.values.length;i++){
   const at=e.valueOffset+i*unit[e.type],value=e.values[i];
   if(e.type===3)bytes.writeUInt16LE(value,at);
   else if(e.type===4)bytes.writeUInt32LE(value,at);
   else bytes.writeDoubleLE(value,at);
  }
 }
 // Buffer.alloc leaves the final next-IFD pointer and alignment bytes zero.
 for(let ty=0;ty<down;ty++)for(let tx=0;tx<across;tx++){
  const offset=offsets[ty*across+tx];
  for(let y=0;y<tileHeight;y++)for(let x=0;x<tileWidth;x++)
   bytes[offset+y*tileWidth+x]=sample(tx*tileWidth+x,ty*tileHeight+y);
 }
 return bytes;
}

/** Independent expected pixel selection; it does not parse the generated TIFF. */
export function expectedGray8Window(window){
 if(!Array.isArray(window)||window.length!==4
  ||!window.every(n=>integer(n,0,256))||window[2]===0||window[3]===0)
  throw Error('AUTHORED_TIFF_FIXTURE_WINDOW');
 const [x,y,width,height]=window,result=[];
 for(let row=0;row<height;row++)for(let col=0;col<width;col++)
  result.push(sample(x+col,y+row));
 return result;
}

/** Return the IFD entry offset, for explicit malformed-tag test mutations. */
export function tiffTagOffset(bytes,tag){
 if(!Buffer.isBuffer(bytes)||bytes.length<8||bytes.toString('ascii',0,2)!=='II'
  ||bytes.readUInt16LE(2)!==42)throw Error('AUTHORED_TIFF_FIXTURE_HEADER');
 const ifd=bytes.readUInt32LE(4);
 if(ifd<8||ifd+2>bytes.length)throw Error('AUTHORED_TIFF_FIXTURE_IFD');
 const count=bytes.readUInt16LE(ifd);
 if(ifd+2+count*12+4>bytes.length)throw Error('AUTHORED_TIFF_FIXTURE_IFD');
 for(let i=0;i<count;i++){
  const at=ifd+2+i*12;if(bytes.readUInt16LE(at)===tag)return at;
 }
 throw Error('AUTHORED_TIFF_FIXTURE_TAG_ABSENT:'+tag);
}
