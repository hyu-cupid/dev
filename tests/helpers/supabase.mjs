// Minimal PostgREST contract fixture. The SQL migration is tested separately
// against a real PostgreSQL cluster; this fixture checks the HTTP integration.
import assert from 'node:assert/strict';
export const secret='sb_secret_'+'s'.repeat(40);
export function mockSupabase(){
  const tables=Object.fromEntries(['profiles','meetings','coupons','metadata','guest_sessions'].map(t=>['eight_'+t,[]]));
  const requests=[];let nextOrder=1;
  const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
  const counts=sha=>({...Object.fromEntries(['profiles','meetings','coupons','guest_sessions'].map(t=>[t,tables['eight_'+t].length])),sha256:sha});
  const fetch=async(input,options={})=>{
    const url=new URL(input),name=url.pathname.replace('/rest/v1/',''),body=options.body?JSON.parse(options.body):undefined;
    requests.push({url,options,body});assert.equal(options.headers.apikey,secret);assert.equal(options.headers.Authorization,undefined);
    if(name.startsWith('rpc/')){
      const rpc=name.slice(4);
      if(rpc==='eight_bootstrap'){
        let date=tables.eight_metadata.find(r=>r.key==='createdAt');
        if(!date){date={key:'createdAt',value:body.p_created_at};tables.eight_metadata.push(date);for(const m of body.p_meetings)tables.eight_meetings.push({id:String(m.id),data:m,revision:0,sort_order:nextOrder++});}
        return response(date.value);
      }
      if(rpc==='eight_compare_and_swap'){
        const row=tables.eight_meetings.find(m=>m.id===body.p_id&&m.revision===body.p_revision);
        if(row){row.data=body.p_data;row.revision++;}return response(!!row);
      }
      if(rpc==='eight_change_credits'){
        const wallet=tables.eight_metadata.find(row=>row.key===body.p_key);
        if((wallet?.value??null)!==body.p_expected)return response(false);
        const meeting=tables.eight_meetings.find(row=>row.id===body.p_meeting_id&&row.revision===body.p_meeting_revision);
        if(body.p_meeting_id&&!meeting)return response(false);
        if(wallet)wallet.value=body.p_next;
        else tables.eight_metadata.push({key:body.p_key,value:body.p_next});
        if(meeting){meeting.data=body.p_meeting;meeting.revision++;}
        return response(true);
      }
      if(rpc==='eight_import_legacy'){
        for(const m of body.p_meetings)if(!tables.eight_meetings.some(r=>r.id===String(m.id)))tables.eight_meetings.push({id:String(m.id),data:m,revision:0,sort_order:nextOrder++});
        for(const id of body.p_coupons)if(!tables.eight_coupons.some(r=>r.user_id===body.p_user_id&&r.coupon_id===id))tables.eight_coupons.push({user_id:body.p_user_id,coupon_id:id});
        return response(null);
      }
      if(rpc==='eight_import_d1'){
        const previous=tables.eight_metadata.find(r=>r.key==='d1_import_sha256');
        if(previous)return previous.value===body.p_sha256?response(counts(body.p_sha256)):response({error:'another snapshot'},409);
        if(Object.values(tables).some(rows=>rows.length))return response({error:'not empty'},409);
        for(const [table,rows] of Object.entries(body.p_snapshot))if(table!=='version')tables['eight_'+table].push(...structuredClone(rows));
        tables.eight_metadata.push({key:'d1_import_sha256',value:body.p_sha256});
        nextOrder=Math.max(0,...tables.eight_meetings.map(m=>m.sort_order))+1;
        return response(counts(body.p_sha256));
      }
      return response({error:'unknown RPC'},404);
    }
    const rows=tables[name];if(!rows)return response({error:'unknown table'},404);
    if((options.method||'GET')==='GET'){
      let selected=rows.filter(r=>[...url.searchParams].every(([k,v])=>['select','order','limit'].includes(k)||v.startsWith('eq.')&&String(r[k])===v.slice(3)||v.startsWith('gt.')&&Number(r[k])>Number(v.slice(3))));
      if(url.searchParams.get('order')==='sort_order.desc')selected=selected.slice().sort((a,b)=>b.sort_order-a.sort_order);
      if(options.headers.Range){const [a,b]=options.headers.Range.split('-').map(Number);selected=selected.slice(a,b+1);}else selected=selected.slice(0,Number(url.searchParams.get('limit')||1000));
      if(url.searchParams.has('select'))selected=selected.map(r=>Object.fromEntries(url.searchParams.get('select').split(',').map(k=>[k,r[k]])));
      return response(selected);
    }
    const pk=name==='eight_profiles'?['user_id']:name==='eight_coupons'?['user_id','coupon_id']:name==='eight_guest_sessions'?['token_hash']:['id'];
    const existing=rows.find(r=>pk.every(k=>r[k]===body[k]));
    if(existing){
      if(options.headers.Prefer==='resolution=merge-duplicates')Object.assign(existing,body);
      else if(options.headers.Prefer!=='resolution=ignore-duplicates')return response({error:'duplicate'},409);
    }else rows.push({...body,...(name==='eight_meetings'?{revision:0,sort_order:nextOrder++}:{})});
    return new Response(null,{status:201});
  };
  return {tables,fetch,requests};
}
