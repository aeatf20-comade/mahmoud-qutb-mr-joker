(function(){
  const TOK='JokerSecure2026Mahmoud';
  localStorage.setItem('x-joker-token',TOK);
  localStorage.setItem('mq_joker_admin_token',TOK);
  const of=window.fetch;
  window.fetch=function(u,o){
    o=o||{};
    o.headers['x-joker-token']=TOK;
    o.headers['x-joker-secret']=TOK;
    return of(u,o);
  };
  window.addEventListener('DOMContentLoaded',function(){
    fetch('/project-context.json').then(function(r){return r.json();}).then(function(data){
      var bar=document.createElement('div');
      bar.setAttribute('style','position:fixed;bottom:14px;left:14px;z-index:99999;background:#0B0D12;border:1px solid #22D3EE;color:#fff;padding:8px 12px;border-radius:10px;display:flex;gap:8px;align-items:center;font-family:Cairo,sans-serif;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,.5)');
      var sel=document.createElement('select');
      sel.setAttribute('style','background:#151923;color:#22D3EE;border:1px solid #334155;padding:4px 8px;border-radius:6px');
      (data.projects||[]).forEach(function(p){
        var o=document.createElement('option');
        o.value=p.slug;
        o.textContent=p.name;
        if(p.slug===data.activeSlug)o.selected=true;
        sel.appendChild(o);
      });
      var pb=document.createElement('a');
      pb.textContent='معاينة';
      pb.target='_blank';
      pb.setAttribute('style','background:#22D3EE;color:#0B0D12;padding:4px 10px;border-radius:6px;text-decoration:none;font-weight:700');
      var zb=document.createElement('a');
      zb.textContent='تحميل ZIP';
      zb.setAttribute('style','background:#A855F7;color:#fff;padding:4px 10px;border-radius:6px;text-decoration:none;font-weight:700');
      function sync(){
        var p=(data.projects||[]).find(function(x){return x.slug===sel.value;})||{previewUrl:'/projects/'+sel.value+'/index.html',downloadUrl:'/exports/'+sel.value+'.zip'};
        pb.href=p.previewUrl;
        zb.href=p.downloadUrl;
      }
      sel.onchange=sync;
      sync();
      bar.appendChild(document.createTextNode('المشروع:'));
      bar.appendChild(sel);
      bar.appendChild(pb);
      bar.appendChild(zb);
      document.body.appendChild(bar);
    });
  });
})();