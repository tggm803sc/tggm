import {NextRequest,NextResponse} from "next/server";
import {db} from "@/lib/db";
import {requirePlayer} from "@/lib/world/auth";
import {parseWebsiteDocument} from "@/lib/websites/project";
import type {Prisma} from "@prisma/client";
export const dynamic="force-dynamic";
const headers={"cache-control":"no-store"};
type Context={params:Promise<{projectId:string}>};
export async function GET(request:NextRequest,context:Context){
 const player=await requirePlayer(request);if(!player)return NextResponse.json({error:"unauthenticated"},{status:401,headers});
 const {projectId}=await context.params;
 try{const project=await db.tggWebsiteProject.findFirst({where:{id:projectId,ownerId:player.id},select:{id:true,slug:true,name:true,revision:true,document:true,updatedAt:true}});
 if(!project)return NextResponse.json({error:"not_found"},{status:404,headers});return NextResponse.json({ok:true,project},{headers});}
 catch{return NextResponse.json({error:"database_unavailable"},{status:503,headers});}
}
export async function PUT(request:NextRequest,context:Context){
 const player=await requirePlayer(request);if(!player)return NextResponse.json({error:"unauthenticated"},{status:401,headers});
 const {projectId}=await context.params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"invalid_json"},{status:400,headers})}
 if(!body||typeof body!=="object"||!Number.isInteger((body as {revision?:unknown}).revision)||(body as {revision:number}).revision<1)return NextResponse.json({error:"invalid_revision"},{status:400,headers});
 const revision=(body as {revision:number}).revision,parsed=parseWebsiteDocument(body);if(!parsed.ok)return NextResponse.json({error:parsed.error},{status:400,headers});
 try{
  const current=await db.tggWebsiteProject.findFirst({where:{id:projectId,ownerId:player.id},select:{revision:true}});
  if(!current)return NextResponse.json({error:"not_found"},{status:404,headers});
  if(current.revision!==revision)return NextResponse.json({error:"stale_revision",revision:current.revision},{status:409,headers});
  const next=revision+1;
  const saved=await db.$transaction(async tx=>{
   const changed=await tx.tggWebsiteProject.updateMany({where:{id:projectId,ownerId:player.id,revision},data:{name:parsed.value.name,slug:parsed.value.slug,document:parsed.value as Prisma.InputJsonValue,revision:next}});
   if(changed.count!==1)return null;
   await tx.tggWebsiteRevision.create({data:{projectId,editorId:player.id,revision:next,document:parsed.value as Prisma.InputJsonValue}});
   return tx.tggWebsiteProject.findUnique({where:{id:projectId},select:{id:true,slug:true,name:true,revision:true,updatedAt:true}});
  });
  if(!saved){const latest=await db.tggWebsiteProject.findFirst({where:{id:projectId,ownerId:player.id},select:{revision:true}});return NextResponse.json({error:"stale_revision",revision:latest?.revision},{status:409,headers});}
  return NextResponse.json({ok:true,project:saved},{headers});
 }catch(error){if((error as {code?:string}).code==="P2002")return NextResponse.json({error:"slug_already_exists"},{status:409,headers});return NextResponse.json({error:"database_unavailable"},{status:503,headers});}
}
