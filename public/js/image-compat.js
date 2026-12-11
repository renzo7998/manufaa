// Browser-side HEIC/HEIF conversion for iPhone photos.
(function(){
  let loader;
  async function loadHeic2Any(){
    if(window.heic2any) return window.heic2any;
    if(!loader){ loader=new Promise((resolve,reject)=>{ const s=document.createElement("script"); s.src="https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js"; s.onload=()=>window.heic2any?resolve(window.heic2any):reject(new Error("HEIC converter did not load.")); s.onerror=()=>reject(new Error("Could not load the iPhone photo converter. Check your internet connection and try again.")); document.head.appendChild(s); }); }
    return loader;
  }
  window.manufaPrepareImage = async function(file){
    if(!file) return file;
    const name=(file.name||"").toLowerCase();
    const heic=/\.(heic|heif)$/.test(name) || /image\/(heic|heif)/i.test(file.type);
    if(!heic){ if(!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) throw new Error("Choose a PNG, JPG, WEBP, GIF or iPhone HEIC/HEIF photo."); return file; }
    const convert=await loadHeic2Any();
    const blob=await convert({blob:file,toType:"image/jpeg",quality:0.88});
    const jpeg=Array.isArray(blob)?blob[0]:blob;
    if(!jpeg) throw new Error("This iPhone photo could not be converted. Try saving it as JPEG and upload again.");
    return new File([jpeg],(file.name||"iphone-photo").replace(/\.(heic|heif)$/i,"")+".jpg",{type:"image/jpeg",lastModified:Date.now()});
  };
})();
