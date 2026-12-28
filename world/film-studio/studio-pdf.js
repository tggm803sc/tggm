import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
GlobalWorkerOptions.workerSrc=workerUrl;
export async function pdfText(file){
 if(file.size>15*1024*1024)throw Error('PDF must be below 15 MB.');
 const task=getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableAutoFetch:true,disableStream:true,enableXfa:false});
 try{const doc=await task.promise,lines=[];let length=0;
 for(let i=1;i<=Math.min(doc.numPages,20)&&length<6000;i++){const page=await doc.getPage(i),content=await page.getTextContent();const text=content.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join('');lines.push(text);length+=text.length;page.cleanup();}
 const result=lines.join('\n').trim().slice(0,6000);if(!result)throw Error('No selectable text. Scanned PDFs need local OCR first.');return result;
 }finally{await task.destroy();}
}
