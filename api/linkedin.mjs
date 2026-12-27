// Server-only endpoint shared by Vite and a serverless deployment.
let cache, pending;
const cutoff=Number(7542493763055665153n>>22n);
export function publicPosts(data,author){
  return (data.elements||[]).filter(p=>p.author===author&&
    p.lifecycleState==='PUBLISHED'&&p.visibility==='PUBLIC'&&!p.reshareContext&&
    /^urn:li:(share|ugcPost):\d+$/.test(p.id)&&p.createdAt>cutoff&&
    typeof p.commentary==='string'&&p.commentary.trim()
  ).slice(0,12).map(p=>({
    id:p.id,text:p.commentary.trim().replace(/\s+/g,' ').slice(0,420),
    year:String(new Date(p.createdAt).getUTCFullYear())
  }));
}
async function load(env){
  const author=env.LINKEDIN_PERSON_URN;
  const query=new URLSearchParams({q:'author',author,sortBy:'CREATED',count:'20'});
  const response=await fetch('https://api.linkedin.com/rest/posts?'+query,{
    headers:{Authorization:'Bearer '+env.LINKEDIN_ACCESS_TOKEN,'LinkedIn-Version':env.LINKEDIN_VERSION||'202606','X-Restli-Protocol-Version':'2.0.0'},
    signal:AbortSignal.timeout(8000),redirect:'error'
  });
  if(!response.ok)throw Error('LinkedIn responded with '+response.status);
  return publicPosts(await response.json(),author);
}
export async function feed(req,res,env){
  res.setHeader('Content-Type','application/json');
  if(req.method!=='GET'){res.statusCode=405;res.end('[]');return}
  if(!env.LINKEDIN_ACCESS_TOKEN||!/^urn:li:person:[\w-]+$/.test(env.LINKEDIN_PERSON_URN||'')){
    res.end('[]');return
  }
  try{
    if(!cache||cache.until<Date.now()){
      pending??=load(env).finally(()=>pending=null);
      cache={data:await pending,until:Date.now()+900000};
    }
    res.setHeader('Cache-Control','public, max-age=60, s-maxage=900');
    res.end(JSON.stringify(cache.data));
  }catch{
    res.statusCode=503;res.end('[]');
  }
}
export default function handler(req,res){return feed(req,res,process.env)}
