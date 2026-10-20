/** Narrow reviewed changes to one exact upstream bundle; node_modules stays verbatim. */
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
export const editorBundleSha256='926e54e5c3aa8f666857ef5fa71f7a7e8c5dbf77c0de7ebaa45b987d9bbac416';
export function patchEditor(source){
 if(createHash('sha256').update(source).digest('hex')!==editorBundleSha256)throw Error('geo-editor-upstream-pin-mismatch');
 const replace=(from,to)=>{if(source.split(from).length!==2)throw Error('geo-editor-patch-anchor');source=source.replace(from,to);};
 replace('    this.setupKeyboardShortcuts();','    // WLS: host-scoped keyboard controls only.');
 replace('    this.setupVertexMarkerStyleListener();','    // WLS: preserve every host layer paint property.');
 replace('        setTimeout(() => this.applyVertexMarkerStyles(), 50);','        // WLS: no delayed cross-layer styling.');
 replace('    const requestId = ++this.drawRequestId;\n    const teardown = this.disableAllModes();','    const teardown = this.disableAllModes();\n    const requestId = this.drawRequestId;');
 replace('  disableAllModes() {\n    let geomanDisable;','  disableAllModes() {\n    ++this.drawRequestId;\n    let geomanDisable;');
 replace('        this.geoman.enableDraw(mode === \"massing\" ? \"polygon\" : mode);','        return this.geoman.enableDraw(mode === \"massing\" ? \"polygon\" : mode);');
 replace('    teardown.then(activate).catch(activate);','    const activation = teardown.then(activate);');
 replace('    this.options.onModeChange?.(mode);\n    this.updateToolbarState();\n  }\n  /**\n   * Apply semi-transparent', '    this.options.onModeChange?.(mode);\n    this.updateToolbarState();\n    return activation;\n  }\n  /**\n   * Apply semi-transparent');
 replace('  enableEditMode(mode) {\n    this.disableAllModes();','  async enableEditMode(mode) {\n    const teardown = this.disableAllModes();\n    const requestId = this.drawRequestId;\n    await teardown;\n    if (requestId !== this.drawRequestId || !this.map) return;');
 replace('            this.geoman.enableGlobalDragMode();','            await this.geoman.enableGlobalDragMode();');
 replace('          this.geoman.enableGlobalEditMode();','          await this.geoman.enableGlobalEditMode();');
 const a=source.indexOf('  logSelectedFeatureCollection(action, feature2) {'),b=source.indexOf('  extractFeatureFromEvent(',a);
 if(a<0||b<0)throw Error('geo-editor-log-anchor');source=source.slice(0,a)+'  logSelectedFeatureCollection() {}\n'+source.slice(b);
 return source;
}
export const geomanBundleSha256='afa79b2182e0d150ebaa4221e65e69d20cf1c3557c93760af80c28b79a69afa5';
export const editorPatch={name:'wls-qualified-geo-editor',setup(build){build.onLoad({filter:/maplibre-gl-geo-editor\/dist\/geo-editor-xSQNnTwE\.js$/},async({path})=>({contents:patchEditor(await readFile(path,'utf8')),loader:'js'}));
 build.onLoad({filter:/@geoman-io\/maplibre-geoman-free\/dist\/maplibre-geoman\.es\.js$/},async({path})=>{const source=await readFile(path,'utf8');if(createHash('sha256').update(source).digest('hex')!==geomanBundleSha256)throw Error('geoman-upstream-pin-mismatch');const images=source.match(/data:image\/png;base64,[A-Za-z0-9+/=]+/g);if(images?.length!==1||createHash('sha256').update(images[0]).digest('hex')!=='a6a5011330f961eb88a60d273cf87a5f63ab3214a62a7d0905bbf22fac2c179d')throw Error('geoman-marker-pin-mismatch');const rewind='let t = mb(e, { mutate: !1 });';if(source.split(rewind).length!==2)throw Error('geoman-import-rewind-anchor');await writeFile('local-results/map-workbench/annotation-marker.png',Buffer.from(images[0].split(',')[1],'base64'));return {contents:source.replace(images[0],'/annotation-marker.png').replace(rewind,'let t = structuredClone(e); // WLS: preserve validated coordinate order.'),loader:'js'};});
}};
