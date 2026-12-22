'use strict';
const assert=require('node:assert/strict');
const {guest}=require('./public.cjs');
module.exports=()=>{
  const headers = new Headers({
    'content-type':'application/json',
    'cache-control':'private, no-store',
    'referrer-policy':'no-referrer',
    'x-frame-options':'DENY',
    'x-content-type-options':'nosniff',
    'x-robots-tag':'noindex',
    'content-security-policy':"default-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; img-src 'self'",
    'set-cookie':'__Host-umiWallet=example; Secure; HttpOnly; SameSite=Lax; Path=/'
  });
  const state={role:'guest', pending:false, lineLinked:false, deliveryErrors:0, csrf:'x'.repeat(40),
    passes:[], review:[], failedJobs:[]};
  const body=JSON.stringify(state);
  guest({headers,body});
  for (const name of ['content-security-policy','cache-control','set-cookie','x-frame-options']) {
    const missing=new Headers(headers);
    missing.delete(name);
    assert.throws(()=>guest({headers:missing,body}));
  }
  for (const change of [{role:'staff'},{passes:[{}]},{review:[{}]},{failedJobs:[{}]},{email:'sample@example.invalid'}])
    assert.throws(()=>guest({headers,body:JSON.stringify({...state,...change})}));
  const cookie=headers.get('set-cookie');
  for (const value of [cookie.replace('HttpOnly',''),cookie.replace('Secure',''),cookie+'; Domain=example.invalid',
    cookie.replace('SameSite=Lax','SameSite=None')]) {
    const broken=new Headers(headers);
    broken.set('set-cookie',value);
    assert.throws(()=>guest({headers:broken,body}));
  }
  return '正常例と13種類の異常例を識別';
};
