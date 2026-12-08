import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHandler } from '../supabase/functions/denuncias/handler.mjs';
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role supabase_auth_admin; create role service_role bypassrls;
create schema auth; create schema extensions;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated,service_role;
grant select on storage.objects to authenticated;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}', email_confirmed_at timestamptz default now(), last_sign_in_at timestamptz, encrypted_password text);
create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),not_after timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid(), auth.jwt() to authenticated;
`);
for (const name of fs.readdirSync(new URL('../supabase/migrations/', import.meta.url)).filter(n => n.endsWith('.sql')).sort()) {
  await db.exec(fs.readFileSync(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8'));
  console.log('PASS migration:', name);
}
const id = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
await db.query(`insert into auth.users(id,email,raw_user_meta_data) values ($1,'one@example.invalid',$2),($3,'two@example.invalid',$4)`, [id, JSON.stringify({nome:'Conta Teste', cpf:'52998224725', nascimento:'2000-01-02', cidade:'Cuiabá',uf:'MT',papel:'administrador'}),other,JSON.stringify({nome:'Outra Conta'})]);
const profile = (await db.query('select * from public.perfis where id=$1',[id])).rows[0];
assert.equal(profile.papel, 'cidadao'); assert.equal(profile.cidade, 'Cuiabá'); assert.equal(profile.telefone_validado,false);
console.log('PASS: trigger cria perfil cidadão e ignora tentativa de escolher papel privilegiado.');
await assert.rejects(db.query(
  'insert into auth.users(id,email,raw_user_meta_data) values(gen_random_uuid(),$1,$2)',
  ['cpf-repetido@example.invalid',JSON.stringify({cpf:'529.982.247-25'})]
), /perfis_cpf_key/);
await db.query('update public.perfis set telefone=$1 where id=$2',['(65) 90000-0000',id]);
await assert.rejects(db.query(
  'insert into auth.users(id,email,raw_user_meta_data) values(gen_random_uuid(),$1,$2)',
  ['telefone-repetido@example.invalid',JSON.stringify({telefone:'+55 65 90000-0000'})]
), /perfis_telefone_unico/);
await assert.rejects(db.query('update public.perfis set telefone=$1 where id=$2',['65900000000',other]), /perfis_telefone_unico/);
await db.query('update public.perfis set telefone=$1 where id=$2',['',id]);
console.log('PASS: CPF e telefone repetidos bloqueados no banco, inclusive com máscara ou DDI.');

await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[id]);
const sid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
await db.query('insert into auth.sessions(id,user_id) values ($1,$2)',[sid,id]);
await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,session_id:sid,app_metadata:{papel:'cidadao'}})]);
await db.exec('set role authenticated;');
assert.equal((await db.query('select id from public.perfis')).rows.length,1);
await db.exec(`update public.perfis set nome='Nome Atualizado' where id='${id}'`);
for(const column of ['papel','ativo']) {
  await assert.rejects(db.exec(`update public.perfis set ${column}=${column==='papel'?"'administrador'":"false"} where id='${id}'`),/permission denied/);
}
assert.equal((await db.query('select nome from public.perfis')).rows[0].nome,'Nome Atualizado');
console.log('PASS: RLS isola usuários, permite editar o próprio nome e bloqueia papel/ativo.');
await db.exec('reset role'); await db.query('update public.perfis set ativo=false where id=$1',[id]);
await db.exec('set role authenticated');
assert.equal((await db.query('select id from public.perfis')).rows.length,0);
assert.equal((await db.query('select private.sessao_ativa() as ok')).rows[0].ok,false);
await db.exec('reset role'); await db.query('update public.perfis set ativo=true where id=$1',[id]);
await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,session_id:sid,app_metadata:{papel:'administrador'}})]);
await db.exec('set role authenticated');
assert.equal((await db.query("select private.tem_papel(array['administrador']) as ok")).rows[0].ok,false);
await db.exec('reset role'); await db.query("update public.perfis set papel='administrador' where id=$1",[id]);
await db.exec('set role authenticated');
assert.equal((await db.query("select private.tem_papel(array['administrador']) as ok")).rows[0].ok,true);
await db.exec('reset role'); await db.query("update auth.sessions set not_after=now()-interval '1 second' where id=$1",[sid]);
await db.exec('set role authenticated');
assert.equal((await db.query('select private.sessao_ativa() as ok')).rows[0].ok,false);
await db.exec('reset role'); await db.query('delete from auth.sessions where id=$1',[sid]);
await db.exec('set role authenticated');
assert.equal((await db.query('select id from public.perfis')).rows.length,0);
await assert.rejects(db.query("insert into public.tentativas_submissao(usuario_id,resultado) values($1,'aceita')",[id]),/row-level security/);
await db.exec('reset role');
assert.equal((await db.query("select has_function_privilege('anon','private.sessao_ativa()','execute') as ok")).rows[0].ok,false);
console.log('PASS: conta inativa, sessão expirada/revogada e papel antigo bloqueados no banco; função privada indisponível para anon.');
await db.query('insert into auth.sessions(id,user_id) values ($1,$2)',[sid,id]);
await db.query("update public.perfis set papel='cidadao' where id=$1",[id]);
await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,session_id:sid,app_metadata:{papel:'cidadao'}})]);
const reportId='33333333-3333-4333-8333-333333333333',key='44444444-4444-4444-8444-444444444444';
const payload={descricao:'Teste de ocorrência com descrição privada.',tipo:'queimada',gravidade:'medio',contato:'CONTATO PRIVADO',endereco:{municipio:'Cuiabá',nomeVia:'Rua privada',coordenadas:null}};
await db.exec('set role service_role');
const save=async(k=key,who=id,ss=sid)=>db.query('select public.registrar_denuncia($1,$2,$3,$4,$5,$6) as r',[reportId,k,who,ss,JSON.stringify(payload),JSON.stringify([{path:reportId+'/foto.jpg',kind:'imagem',type:'image/jpeg',size:100}])]);
const saved=(await save()).rows[0].r;
assert.match(saved.protocolo,/^QMD-\d{4}-[A-F0-9]{32}$/);
assert.deepEqual((await save()).rows[0].r,saved);
assert.equal((await db.query('select count(*)::int as n from public.denuncias')).rows[0].n,1);
await assert.rejects(save('55555555-5555-4555-8555-555555555555',other,sid),/Sessão inválida/);
await assert.rejects(db.query('select public.consultar_denuncia_publica($1)',[saved.protocolo]),/permission denied/);
assert.equal((await db.query("select public.consumir_limite_denuncias('teste',1,60) as ok")).rows[0].ok,true);
assert.equal((await db.query("select public.consumir_limite_denuncias('teste',1,60) as ok")).rows[0].ok,false);
await db.exec('reset role');
await db.query('insert into storage.objects(bucket_id,name) values($1,$2)',['denuncias',reportId+'/foto.jpg']);
await db.exec('set role authenticated');
assert.equal((await db.query('select * from public.denuncias')).rows.length,1);
assert.equal((await db.query('select * from storage.objects')).rows.length,1);
await assert.rejects(db.query('select public.consultar_denuncia_publica($1)',[saved.protocolo]),/permission denied/);
await assert.rejects(save(),/permission denied/);
await assert.rejects(db.exec("update public.denuncias set status='resolvida'"),/permission denied/);
await db.exec('reset role');
const otherSid='66666666-6666-4666-8666-666666666666';
await db.query('insert into auth.sessions(id,user_id) values($1,$2)',[otherSid,other]);
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[other]);
await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:other,session_id:otherSid,app_metadata:{papel:'cidadao'}})]);
await db.exec('set role authenticated');
assert.equal((await db.query('select * from public.denuncias')).rows.length,0);
assert.equal((await db.query('select * from storage.objects')).rows.length,0);
await db.exec('reset role');
assert.equal((await db.query("select has_function_privilege('anon','public.registrar_denuncia(uuid,uuid,uuid,uuid,jsonb,jsonb)','execute') as ok")).rows[0].ok,false);
console.log('PASS: envio atômico e idempotente, protocolo seguro, consulta sem dados privados, limite no servidor e anexos isolados por RLS.');
const aid='77777777-7777-4777-8777-777777777777',oid='88888888-8888-4888-8888-888888888888';
const asid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',osid='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,'admin@example.invalid','{\"nome\":\"Admin Teste\"}'),($2,'operador@example.invalid','{\"nome\":\"Operador Teste\"}')",[aid,oid]);
await db.query("update public.perfis set papel='administrador' where id=$1",[aid]);
await db.query("update public.perfis set papel='operador' where id=$1",[oid]);
await db.query('insert into auth.sessions(id,user_id) values($1,$2),($3,$4)',[asid,aid,osid,oid]);
async function act(who,sess,papel){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[who]);await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:who,session_id:sess,app_metadata:{papel}})]);await db.exec('set role authenticated');}
await act(other,otherSid,'cidadao');
await assert.rejects(db.query('select public.listar_ocorrencias()'),/Acesso restrito/);
await assert.rejects(db.query("select public.atualizar_status_ocorrencia($1,'em_analise','',1)",[reportId]),/Acesso restrito/);
await act(oid,osid,'operador');
const opRows=(await db.query('select public.listar_ocorrencias() as r')).rows[0].r;
assert.equal(opRows.find(r=>r.protocolo===saved.protocolo).numero_operacional,1);
assert.equal(opRows.length,1);assert.equal(opRows[0].detalhes.contato,undefined);assert.equal(opRows[0].userEmail,null);
assert.equal((await db.query('select * from public.denuncias')).rows.length,0);
assert.equal((await db.query('select * from public.perfis')).rows.length,1);
assert.equal((await db.query('select * from storage.objects')).rows.length,1);
await assert.rejects(db.query('select public.listar_usuarios_painel()'),/Acesso restrito/);
await assert.rejects(db.query("select public.editar_usuario_painel($1,'Hack Teste','administrador',true)",[other]),/Acesso restrito/);
await assert.rejects(db.query("select public.atualizar_status_ocorrencia($1,'resolvida','',1)",[reportId]),/exige um administrador/);
await db.query("select public.atualizar_status_ocorrencia($1,'em_analise','Equipe verificando local.',1)",[reportId]);
await assert.rejects(db.query("select public.atualizar_status_ocorrencia($1,'encaminhada','',1)",[reportId]),/outra pessoa/);
await db.query("select public.atualizar_status_ocorrencia($1,'em_analise','Complemento de triagem.',2)",[reportId]);
await db.query("select public.atualizar_status_ocorrencia($1,'resolvida','Ocorrência resolvida.',3)",[reportId]);
await assert.rejects(db.query("select public.atualizar_status_ocorrencia($1,'em_analise','Tentar reabrir.',4)",[reportId]),/exige um administrador/);
await act(aid,asid,'administrador');
const adminRows=(await db.query('select public.listar_ocorrencias() as r')).rows[0].r;
assert.equal(adminRows[0].detalhes.contato,'CONTATO PRIVADO');assert.equal(adminRows[0].userEmail,'one@example.invalid');assert.equal(adminRows[0].versao,4);
assert.equal(adminRows[0].historico_status.length,4);
assert.equal(adminRows[0].historico_status[1].observacao,'Equipe verificando local.');
await assert.rejects(db.query("select public.atualizar_status_ocorrencia($1,'em_analise','',4)",[reportId]),/justificativa/);
await db.query("select public.atualizar_status_ocorrencia($1,'em_analise','Reabertura para revisão.',4)",[reportId]);
assert.equal((await db.query('select public.listar_usuarios_painel() as r')).rows[0].r.length,4);
await assert.rejects(db.query("select public.editar_usuario_painel($1,'Admin Teste','cidadao',true)",[aid]),/próprio acesso/);
await db.query("select public.editar_usuario_painel($1,'Outra Conta Editada','operador',true)",[other]);
await db.exec('reset role');
assert.equal((await db.query('select raw_app_meta_data from auth.users where id=$1',[other])).rows[0].raw_app_meta_data.papel,'operador');
assert.equal((await db.query('select id from auth.sessions where user_id=$1',[other])).rows.length,0);
assert.equal((await db.query("select alterado_por from public.historico_status where denuncia_id=$1 and observacao='Equipe verificando local.'",[reportId])).rows[0].alterado_por,oid);
await act(aid,asid,'administrador');
await db.query("select public.editar_usuario_painel($1,'Operador Teste','operador',false)",[oid]);
await act(oid,osid,'operador');
await assert.rejects(db.query('select public.listar_ocorrencias()'),/Acesso restrito/);
assert.equal((await db.query('select * from storage.objects')).rows.length,0);
await db.exec('reset role');
assert.equal((await db.query("select has_function_privilege('anon','public.atualizar_status_ocorrencia(uuid,text,text,bigint)','execute') as ok")).rows[0].ok,false);
console.log('PASS: triagem com versões, histórico com autor, matriz de permissões, projeção sem contato para operador e gestão administrativa com revogação de sessões.');
await db.query("update auth.users set email='notificacao@example.test' where id=$1",[id]);
await db.exec('delete from private.avisos_status_email');
await db.query("insert into private.config_avisos_email(id,chave_hash,habilitado) values(true,encode(sha256(convert_to($1,'UTF8')),'hex'),true)",['test-worker-key-012345678901234567890123456789']);
await db.query('update public.perfis set notif_email=false where id=$1',[id]);
await act(aid,asid,'administrador');
await db.query("select public.atualizar_status_ocorrencia($1,'encaminhada','Teste sem avisos.',5)",[reportId]);
await db.exec('reset role');assert.equal((await db.query('select count(*)::int as n from private.avisos_status_email')).rows[0].n,0);
await db.query('update public.perfis set notif_email=true where id=$1',[id]);
await db.query("update public.perfis set ativo=true where id=$1",[oid]);
await db.query('insert into auth.sessions(id,user_id) values($1,$2) on conflict(id) do nothing',[osid,oid]);
await act(oid,osid,'operador');
await db.query("select public.atualizar_status_ocorrencia($1,'resolvida','Teste de aviso autorizado.',6)",[reportId]);
await db.query("select public.atualizar_status_ocorrencia($1,'resolvida','Nota sem mudança de status.',7)",[reportId]);
await db.exec('reset role');assert.equal((await db.query('select count(*)::int as n from private.avisos_status_email')).rows[0].n,2);
await db.exec('set role service_role');
await assert.rejects(db.query("select public.reservar_avisos_email('chave-incorreta',5)"),/Executor não autorizado/);
const workerKey='test-worker-key-012345678901234567890123456789';
const reserve=async()=>(await db.query('select public.reservar_avisos_email($1,5) as jobs',[workerKey])).rows[0].jobs;
const jobs=await reserve();assert.equal(jobs.length,2);assert.equal(jobs[0].destinatario,'notificacao@example.test');
assert.ok(jobs.every(job=>job.tipo==='status' && job.status==='resolvida'));
assert.deepEqual(jobs.map(job=>job.observacao).sort(),['Nota sem mudança de status.','Teste de aviso autorizado.']);
assert.equal((await reserve()).length,0);
const finish=async(job,provider,error,retry=true)=>(await db.query('select public.finalizar_aviso_email($1,$2,$3,$4,$5,$6) as ok',[workerKey,job.id,job.reserva_token,provider,error,retry])).rows[0].ok;
assert.equal(await finish({...jobs[0],reserva_token:'99999999-9999-4999-8999-999999999999'},'provider-id',null),false);
assert.equal(await finish(jobs[0],'provider-id',null),true);
assert.equal(await finish(jobs[1],'provider-note',null),true);assert.equal(await finish(jobs[0],'provider-id',null),false);
await db.exec('reset role');
await act(aid,asid,'administrador');
await db.query("select public.atualizar_status_ocorrencia($1,'em_analise','Reabertura autorizada no teste.',8)",[reportId]);
await db.exec('reset role');await db.query('update public.perfis set notif_email=false where id=$1',[id]);
await db.exec('set role service_role');assert.equal((await reserve()).length,0);
await db.exec('reset role');assert.equal((await db.query("select count(*)::int as n from private.avisos_status_email where estado='cancelado'")).rows[0].n,1);
await db.query('update public.perfis set notif_email=true where id=$1',[id]);
await act(aid,asid,'administrador');await db.query("select public.atualizar_status_ocorrencia($1,'encaminhada','Retentativa controlada.',9)",[reportId]);
await db.exec('reset role');await db.exec('set role service_role');
const firstTry=(await reserve())[0];assert.equal(await finish(firstTry,null,'resend_http_503',true),true);assert.equal((await reserve()).length,0);
await db.exec('reset role');await db.query('update private.avisos_status_email set tentar_em=now() where id=$1',[firstTry.id]);
await db.exec('set role service_role');const secondTry=(await reserve())[0];assert.equal(secondTry.id,firstTry.id);assert.notEqual(secondTry.reserva_token,firstTry.reserva_token);
assert.equal(await finish(secondTry,null,'resend_http_403',false),true);
await db.exec('reset role');
assert.equal((await db.query("select estado from private.avisos_status_email where id=$1",[firstTry.id])).rows[0].estado,'falhou');
await act(aid,asid,'administrador');assert.equal((await db.query('select public.listar_avisos_email($1) as r',[reportId])).rows[0].r.length,4);
await act(id,sid,'cidadao');await assert.rejects(db.query('select public.listar_avisos_email($1)',[reportId]),/Acesso restrito/);
await assert.rejects(db.query('select public.reservar_avisos_email($1,5)',[workerKey]),/permission denied/);
await db.exec('reset role');
console.log('PASS: avisos do bombeiro incluem mudanças e observações; respeitam preferência, com reserva exclusiva, cancelamento, backoff e confirmação idempotente.');

await db.exec('delete from private.avisos_status_email');
const initialHistory=async()=>db.query("insert into public.historico_status(denuncia_id,status_novo,observacao) values($1,'recebida','PRIVATE-OBSERVATION')",[reportId]);
await db.query('update public.perfis set notif_email=false where id=$1',[id]);
await initialHistory();
assert.equal((await db.query('select count(*)::int n from private.avisos_status_email')).rows[0].n,0);
await db.query('update public.perfis set notif_email=true,ativo=false where id=$1',[id]);
await initialHistory();
assert.equal((await db.query('select count(*)::int n from private.avisos_status_email')).rows[0].n,0);
await db.query('update public.perfis set ativo=true where id=$1',[id]);
await db.query('update auth.users set email_confirmed_at=null where id=$1',[id]);
await initialHistory();
assert.equal((await db.query('select count(*)::int n from private.avisos_status_email')).rows[0].n,0);
await db.query('update auth.users set email_confirmed_at=now() where id=$1',[id]);
await initialHistory();await initialHistory();
assert.equal((await db.query("select count(*)::int n from private.avisos_status_email where tipo='protocolo'")).rows[0].n,1);
await db.exec('set role service_role');
const initialJobs=await reserve();assert.equal(initialJobs.length,1);
assert.match(initialJobs[0].protocolo,/^QMD-\d{6}$/);
assert.equal(initialJobs[0].tipo,'protocolo');assert.equal(initialJobs[0].destinatario,'notificacao@example.test');
assert.equal(initialJobs[0].status,'recebida');assert.equal('observacao' in initialJobs[0],false);
assert.equal(await finish(initialJobs[0],'provider-protocol-id',null),true);
assert.equal((await reserve()).length,0);
await db.exec('reset role');
console.log('PASS: protocolo inicial único respeita conta ativa, confirmação e preferência; o protocolo não leva observação.');

const currentVersion=(await db.query('select versao from public.denuncias where id=$1',[reportId])).rows[0].versao;
await act(aid,asid,'administrador');await db.query("select public.atualizar_status_ocorrencia($1,'resolvida','',$2)",[reportId,currentVersion]);
await db.exec('reset role');await db.exec('set role service_role');
const plainJobs=await reserve();assert.equal(plainJobs.length,1);assert.equal(plainJobs[0].tipo,'status');assert.equal('observacao' in plainJobs[0],false);
assert.equal(await finish(plainJobs[0],'provider-plain-id',null),true);
await db.exec('reset role');
console.log('PASS: aviso de status leva a observação quando existe e sai sem o campo quando não existe.');

const anonymousId='abababab-abab-4bab-8bab-abababababab';
const anonymousKey='cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd';
const claimSecret='a'.repeat(64);
const mediaPath=anonymousId+'/record.webm';
await db.query("update public.perfis set ativo=true where id=$1",[oid]);
await db.query("insert into auth.sessions(id,user_id) values($1,$2) on conflict(id) do nothing",[osid,oid]);
const anonymousArgs=[anonymousId,anonymousKey,JSON.stringify({...payload,descricao:'',riscoAVidaResposta:'sim',endereco:{...payload.endereco,municipioIbge:'5103403'}}),JSON.stringify([{path:mediaPath,kind:'audio',type:'audio/webm',size:100}]),claimSecret];
await db.exec('set role service_role');
const anonymous=(await db.query("select public.registrar_denuncia_com_comprovante($1,$2,null,null,$3,$4,encode(sha256(convert_to($5,'UTF8')),'hex')) as r",anonymousArgs)).rows[0].r;
assert.equal((await db.query("select public.verificar_sessao_denuncia($1,$2) ok",[oid,osid])).rows[0].ok,false);
await db.exec('reset role');
await db.query('insert into storage.objects(bucket_id,name) values($1,$2)',['denuncias',mediaPath]);
assert.equal((await db.query("select detalhes#>>'{endereco,municipioIbge}' as code from public.denuncias where id=$1",[anonymousId])).rows[0].code,'5103403');
await assert.rejects(db.query("update public.perfis set cidade='Cuiabá',uf='SP' where id=$1",[other]),/Município e UF inválidos/);
await act(oid,osid,'operador');
await assert.rejects(db.query('select public.vincular_denuncia_anonima($1,$2,$3)',[anonymous.protocolo,claimSecret,oid]),/Acesso restrito/);
await db.exec('reset role');
await db.query("update public.perfis set papel='cidadao',ativo=true where id=$1",[other]);
await db.query('insert into auth.sessions(id,user_id) values($1,$2)',[otherSid,other]);
const resumoAnonimo = async () => (await db.query(
  'select public.resumir_denuncias_com_indicios() as dados'
)).rows[0].dados.relatos.find(relato=>relato.id===anonymousId);
await act(aid,asid,'administrador');
const antesDoVinculo = await resumoAnonimo();
assert.equal(antesDoVinculo.envio_anonimo,true);
assert.equal(antesDoVinculo.vinculado_a_conta,false);
const ocorrenciaAnonima = async () => (await db.query('select public.listar_ocorrencias() as r')).rows[0].r.find(r=>r.id===anonymousId);
assert.equal((await ocorrenciaAnonima()).conta_vinculada_nome,null);
await act(oid,osid,'operador');
assert.equal((await ocorrenciaAnonima()).conta_vinculada_nome,null);
await act(other,otherSid,'cidadao');
const claim=(secret,account=other)=>db.query('select public.vincular_envio_anonimo($1,$2) ok',[secret,account]).then(r=>r.rows[0].ok);
assert.equal(await claim('f'.repeat(64)),false);
assert.equal((await db.query('select name from storage.objects where name=$1',[mediaPath])).rows.length,0);
assert.equal(await claim(claimSecret),true);
assert.equal(await claim(claimSecret),true);
await act(aid,asid,'administrador');
const depoisDoVinculo = await resumoAnonimo();
assert.equal(depoisDoVinculo.envio_anonimo,true);
assert.equal(depoisDoVinculo.vinculado_a_conta,true);
const contaVinculada = await ocorrenciaAnonima();
assert.equal(contaVinculada.envio_anonimo,true);
assert.ok(contaVinculada.conta_vinculada_nome);
const eventosVinculo = (await db.query(
  "select id, ator_id, dados_novos->>'denunciante_id' as conta from public.logs_auditoria where registro_id=$1 and acao='UPDATE' and (dados_anteriores->>'denunciante_id') is null and dados_novos->>'denunciante_id'=$2",
  [anonymousId,other]
)).rows;
assert.deepEqual(eventosVinculo.map(({ator_id,conta})=>({ator_id,conta})),[{ator_id:other,conta:other}]);
assert.deepEqual((await db.query('select * from public.detalhar_auditoria($1)',[eventosVinculo[0].id])).rows, [
  {campo:'conta_vinculada',anterior:'Sem vínculo',novo:contaVinculada.conta_vinculada_nome,anterior_registrado:true,novo_registrado:true}
]);
assert.equal(Object.hasOwn(depoisDoVinculo,'denunciante_id'),false);
assert.equal(Object.hasOwn(depoisDoVinculo,'userEmail'),false);
await act(other,otherSid,'cidadao');
assert.equal((await db.query('select name from storage.objects where name=$1',[mediaPath])).rows.length,1);
await act(id,sid,'cidadao');
await assert.rejects(claim(claimSecret),/Acesso restrito/);
assert.equal(await claim(claimSecret,id),false);
await act(oid,osid,'operador');
const assigned=(await db.query('select public.listar_ocorrencias() as r')).rows[0].r.find(r=>r.id===anonymousId);
assert.equal(assigned.userEmail,null);
assert.equal(assigned.envio_anonimo,true);
assert.equal(assigned.conta_vinculada_nome,contaVinculada.conta_vinculada_nome);
assert.equal(assigned.detalhes.contato,undefined);
assert.equal(assigned.historico_status[0].status_novo,'recebida');
assert.equal(assigned.midias_denuncia[0].tipo_midia,'audio');
await db.exec('reset role');
await db.query('update private.comprovantes_denuncia set consumido=false where denuncia_id=$1',[anonymousId]);
await act(oid,osid,'operador');
assert.equal((await ocorrenciaAnonima()).conta_vinculada_nome,contaVinculada.conta_vinculada_nome);
await db.exec('reset role');
await db.query('update private.comprovantes_denuncia set consumido=true where denuncia_id=$1',[anonymousId]);
await db.exec('reset role');
const claimNotices=(await db.query(
  "select usuario_id,tipo,status_novo from private.avisos_status_email where denuncia_id=$1",
  [anonymousId]
)).rows;
assert.deepEqual(claimNotices,[{usuario_id:other,tipo:'protocolo',status_novo:'recebida'}]);
await act(aid,asid,'administrador');
assert.equal((await db.query('select public.listar_avisos_email($1) as r',[anonymousId])).rows[0].r[0].tipo,'protocolo');
await db.exec('reset role');
assert.equal((await db.query(
  "select to_regprocedure('public.enfileirar_mensagem_denuncia(uuid,uuid,text)') is null as removida"
)).rows[0].removida,true);
const legacySecret='b'.repeat(64);
const legacyId='bbbbbbbb-2345-4bbb-8bbb-bbbbbbbbbbbb';
const legacyHash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(legacySecret)))].map(b=>b.toString(16).padStart(2,'0')).join('');
const legacyKey=[legacyHash.slice(0,8),legacyHash.slice(8,12),'4'+legacyHash.slice(13,16),'8'+legacyHash.slice(17,20),legacyHash.slice(20,32)].join('-');
await db.exec('set role service_role');
await db.query('select public.registrar_denuncia($1,$2,null,null,$3,$4)',[legacyId,legacyKey,JSON.stringify(payload),'[]']);
await act(other,otherSid,'cidadao');
assert.equal(await claim(legacyKey),false);
assert.equal(await claim('e'.repeat(64)),false);
assert.equal(await claim(legacySecret),true);
await act(id,sid,'cidadao');
assert.equal(await claim(legacySecret,id),false);
await db.exec('reset role');
console.log('PASS: vínculo com a função de envio anterior exige o segredo, inclusive após login.');
console.log('PASS: vínculo, isolamento de áudio e validação de município no banco.');
const alvoTriagem = 'abababab-1111-4111-8111-111111111111';
const vizinhaTriagem = 'abababab-2222-4222-8222-222222222222';
const distanteTriagem = 'abababab-3333-4333-8333-333333333333';
const coordenadas = {latitude:-15.6,longitude:-56.1};
const relatar = (idEnvio, usuario, sessao, pos, risco) => db.query(
  'select public.registrar_denuncia($1,gen_random_uuid(),$2,$3,$4,$5)',
  [idEnvio,usuario,sessao,JSON.stringify({...payload,riscoAVidaResposta:risco,endereco:{...payload.endereco,coordenadas:pos}}),'[]']
);
await db.exec('set role service_role');
await relatar(vizinhaTriagem,null,null,{latitude:-15.60089,longitude:-56.1},'nao');
await relatar(distanteTriagem,null,null,{latitude:-15.59909,longitude:-56.1},'nao');
await relatar('abababab-4444-4444-8444-444444444444',id,sid,null,'nao');
await relatar('abababab-5555-4555-8555-555555555555',id,sid,null,'nao');
await relatar('abababab-6666-4666-8666-666666666666',id,sid,null,'nao');
await relatar(alvoTriagem,id,sid,coordenadas,'sim');
const indicios = async idEnvio => (await db.query('select public.consultar_indicios_triagem($1) as dados',[idEnvio])).rows[0].dados;
await db.exec('reset role');
await db.exec('set role anon');
await assert.rejects(indicios(alvoTriagem),/permission denied/);
await act(id,sid,'cidadao');
await assert.rejects(indicios(alvoTriagem),/Acesso restrito/);
await act(oid,osid,'operador');
assert.deepEqual(await indicios(alvoTriagem),{risco:'atencao_prioritaria',volume_repetido:true,proximas:1,tem_coordenadas:true});
assert.deepEqual(await indicios(vizinhaTriagem),{risco:'revisar',volume_repetido:false,proximas:1,tem_coordenadas:true});
const vinculoAnterior=await indicios(legacyId);
assert.equal(vinculoAnterior.volume_repetido,false);
assert.equal(vinculoAnterior.tem_coordenadas,false);
await db.exec('reset role');
console.log('PASS: indícios de triagem isolam permissões, não atribuem denúncia anônima vinculada à conta e comparam localização e risco.');
await db.query("update auth.users set last_sign_in_at=now() where id=$1",[id]);
await db.query("update auth.users set last_sign_in_at=now()-interval '2 days' where id=$1",[other]);
const verificarSenha = async (conta, valid) => (await db.query(
  'select public.registrar_verificacao_senha($1) as dados',
  [JSON.stringify({user_id:conta,valid})]
)).rows[0].dados;
await db.exec('set role supabase_auth_admin');
for (let tentativa=0; tentativa<5; tentativa++) {
  assert.deepEqual(await verificarSenha(id,false),{decision:'continue'});
}
assert.deepEqual(await verificarSenha(id,true),{decision:'continue'});
await db.exec('reset role');
await db.exec('set role service_role');
for (let tentativa=0; tentativa<4; tentativa++) {
  assert.equal((await db.query("select public.consumir_limite_denuncias('envio-rajada:teste',3,60) as permitido")).rows[0].permitido,tentativa<3);
}
const resumoSeguranca = async () => (await db.query('select public.resumo_seguranca() as dados')).rows[0].dados;
await act(oid,osid,'operador');
await assert.rejects(resumoSeguranca(),/Acesso restrito/);
await assert.rejects(db.query('select public.listar_denuncias_com_indicios()'),/Acesso restrito/);
await assert.rejects(db.query('select public.resumir_denuncias_com_indicios()'),/Acesso restrito/);
await assert.rejects(verificarSenha(id,true),/permission denied/);
await act(aid,asid,'administrador');
const resumo = await resumoSeguranca();
const listaTriagem = (await db.query('select public.listar_denuncias_com_indicios() as dados')).rows[0].dados;
const resumoTriagem = (await db.query('select public.resumir_denuncias_com_indicios() as dados')).rows[0].dados;
assert.deepEqual(resumoTriagem.relatos,listaTriagem);
assert.equal(resumoTriagem.sinalizadas,listaTriagem.length);
assert.ok(resumoTriagem.avaliadas>=resumoTriagem.sinalizadas);
const vizinha = listaTriagem.find(registro => registro.id === vizinhaTriagem);
assert.equal(vizinha.envio_anonimo,true);
assert.equal(vizinha.indicios.proximas,1);
assert.equal(Object.hasOwn(vizinha,'denunciante_id'),false);
assert.equal(listaTriagem.find(registro => registro.id === alvoTriagem).indicios.volume_repetido,true);

assert.equal(resumo.contas_com_login_recente,1);
assert.equal(resumo.falhas_senha,5);
assert.equal(resumo.verificacoes_validas,1);
assert.equal(resumo.janelas_rajada_atingidas,1);
assert.equal(resumo.contas_em_atencao[0].conta,id);
assert.equal(resumo.contas_em_atencao[0].falhas_recentes,5);
await db.exec('reset role');
await db.exec('begin');
await db.query("update public.denuncias set criado_em=now()-interval '24 hours 1 second' where id=$1",[alvoTriagem]);
await act(aid,asid,'administrador');
const triagemExpirada = (await db.query('select public.resumir_denuncias_com_indicios() as dados')).rows[0].dados;
assert.ok(!triagemExpirada.relatos.some(r=>r.id===alvoTriagem));
await db.exec('reset role');
assert.equal((await db.query('select status from public.denuncias where id=$1',[alvoTriagem])).rows[0].status,'recebida');
await db.exec('rollback');
console.log('PASS: hook monitora tentativas sem bloquear senha válida, resumo é exclusivo da administração e rajada é limitada.');
const origemMovel = 'd'.repeat(64);
await db.exec('set role service_role');
const consumirRajada = async () => (await db.query(
  'select public.consumir_rajada_denuncias($1) as permitido',[origemMovel]
)).rows[0].permitido;
for (let tentativa=0; tentativa<4; tentativa++) assert.equal(await consumirRajada(),tentativa<3);
await db.query("update private.limites_denuncias set janela=janela-interval '61 seconds' where chave=$1",
  ['envio-movel:'+origemMovel]);
assert.equal(await consumirRajada(),true);
const parecido = async (ponto = coordenadas) => (await db.query(
  'select public.verificar_relato_parecido($1) as existe',
  [JSON.stringify({tipo:payload.tipo,endereco:{...payload.endereco,coordenadas:ponto}})]
)).rows[0].existe;
await act(id,sid,'cidadao');
assert.equal(await parecido(),true);
assert.equal(await parecido({ latitude:-15.62, longitude:-56.1 }),false);
await act(oid,osid,'operador');
await assert.rejects(parecido(),/Acesso restrito/);
await db.exec('reset role');
console.log('PASS: limite móvel expira em 60 segundos e o aviso de duplicidade consulta a própria conta.');
const relacoes = async relato => (await db.query(
  'select public.listar_relacoes_operacionais($1) as dados',[relato]
)).rows[0].dados;
const relacionar = async (a,b,vincular,motivo) => (await db.query(
  'select public.alterar_relacao_operacional($1,$2,$3,$4) as alterado',[a,b,vincular,motivo]
)).rows[0].alterado;
const agrupamentos = async () => (await db.query(
  'select public.listar_agrupamentos_operacionais() as pares'
)).rows[0].pares;
const motivo = 'Mesmo trecho da rodovia e horário conferido';
await act(id,sid,'cidadao');
await assert.rejects(relacoes(alvoTriagem),/Acesso restrito/);
await assert.rejects(agrupamentos(),/Acesso restrito/);
await assert.rejects(relacionar(alvoTriagem,vizinhaTriagem,true,motivo),/Acesso restrito/);
await act(oid,osid,'operador');
assert.equal((await relacoes(alvoTriagem)).sugestoes[0].id,vizinhaTriagem);
await assert.rejects(relacionar(alvoTriagem,alvoTriagem,true,motivo),/dois relatos/);
assert.equal((await relacoes(alvoTriagem)).sugestoes.some(r=>r.id===distanteTriagem),false);
await assert.rejects(relacionar(alvoTriagem,distanteTriagem,true,motivo),/100 metros/);
await assert.rejects(relacionar(alvoTriagem,legacyId,true,motivo),/100 metros/);
assert.equal(await relacionar(alvoTriagem,vizinhaTriagem,true,motivo),true);
assert.equal(await relacionar(vizinhaTriagem,alvoTriagem,true,motivo),false);
assert.deepEqual(await agrupamentos(), [[...[alvoTriagem, vizinhaTriagem].sort(), alvoTriagem]]);
const relatoVinculado = await relacoes(vizinhaTriagem);
assert.ok(relatoVinculado.principal?.protocolo);
assert.deepEqual(relatoVinculado.sugestoes,[]);
assert.equal((await indicios(alvoTriagem)).proximas,0);
assert.equal((await indicios(vizinhaTriagem)).proximas,0);
await assert.rejects(relacionar(vizinhaTriagem,legacyId,true,motivo),/relato principal/);
await assert.rejects(relacionar(legacyId,vizinhaTriagem,true,motivo),/faz parte de um grupo/);
const confirmados = relatoVinculado.vinculados;
assert.equal(confirmados[0].id,alvoTriagem);
assert.ok(confirmados[0].numero_operacional>0);
assert.equal(confirmados[0].justificativa,motivo);
assert.equal(Object.hasOwn(confirmados[0],'denunciante_id'),false);
await assert.rejects(relacionar(alvoTriagem,vizinhaTriagem,false,motivo),/Acesso restrito/);
await act(aid,asid,'administrador');
const triagemAgrupada = (await db.query('select public.resumir_denuncias_com_indicios() as dados')).rows[0].dados;
const linhaAgrupada = triagemAgrupada.relatos.filter(r=>[alvoTriagem,vizinhaTriagem].includes(r.id));
assert.equal(linhaAgrupada.length,1);
assert.equal(linhaAgrupada[0].id,alvoTriagem);
assert.equal(linhaAgrupada[0].indicios.risco,'atencao_prioritaria');
const motivoDesfazer = 'Equipe confirmou incêndios diferentes';
assert.equal(await relacionar(alvoTriagem,vizinhaTriagem,false,motivoDesfazer),true);
assert.equal((await relacoes(alvoTriagem)).vinculados.length,0);
assert.equal((await indicios(alvoTriagem)).proximas,1);
assert.deepEqual(await agrupamentos(), []);
await db.exec('reset role');
const auditoriaVinculos = (await db.query(
  "select ator_id,acao,dados_novos->>'justificativa' motivo from public.logs_auditoria where entidade='vinculos_operacionais' order by acao desc"
)).rows;
assert.deepEqual(auditoriaVinculos,[
  {ator_id:oid,acao:'INSERT',motivo},
  {ator_id:aid,acao:'DELETE',motivo:motivoDesfazer},
]);
const originais=(await db.query('select id,status from public.denuncias where id in ($1,$2)',[alvoTriagem,vizinhaTriagem])).rows;
assert.equal(originais.length,2);
assert.ok(originais.every(relato=>relato.status==='recebida'));
console.log('PASS: vínculo operacional simétrico e auditado preserva os relatos e só o administrador pode desfazer.');
await db.exec('set role service_role');
const rpcIntegracao = {
  status_mecanismo_denuncias: [[], ''],
  consumir_rajada_denuncias: [['p_origem'], '$1'],
  consumir_limite_denuncias: [['p_chave','p_limite','p_segundos'], '$1,$2,$3'],
  verificar_sessao_denuncia: [['p_usuario','p_sessao'], '$1,$2'],
  registrar_denuncia: [['p_id','p_chave','p_usuario','p_sessao','p_dados','p_midias'], '$1,$2,$3,$4,$5,$6'],
};
const edgeIntegrado = createHandler({
  secret: 'teste-integracao-seguranca',
  admin: {
    async rpc(nome, args = {}) {
      const [chaves, parametros] = rpcIntegracao[nome];
      try {
        const {rows} = await db.query(`select public.${nome}(${parametros}) as resultado`, chaves.map(chave => {
          const valor = args[chave];
          return valor && typeof valor === 'object' ? JSON.stringify(valor) : valor;
        }));
        return {data:rows[0].resultado};
      } catch (error) { return {error}; }
    },
    from: () => ({select: () => ({eq: (_campo,chave) => ({async maybeSingle(){
      const {rows} = await db.query('select id,protocolo,denunciante_id from public.denuncias where chave_envio=$1',[chave]);
      return {data:rows[0] ?? null};
    }})})}),
    auth:{getUser:async()=>({data:{user:{id,email_confirmed_at:'2026-11-28'}}})}
  }
});
const cabecalhosTeste = {origin:'http://localhost:5500','x-forwarded-for':'192.0.2.44'};
let retorno = await edgeIntegrado(new Request('https://exemplo.invalid',{headers:cabecalhosTeste}));
assert.deepEqual(await retorno.json(),{mecanismo:'mecanismo-v1',pronto:true});
for (const [indice, vincular] of [false,true,false,true,false].entries()) {
  const dados = {...payload,vincular,situacao:'ativo',riscoAVidaResposta:'nao',equipeNoLocal:'nao-sei',privacidade:{aceito:true}};
  const body = new FormData();
  body.set('dados',JSON.stringify(dados));
  body.set('chave',crypto.randomUUID());
  const headers = {...cabecalhosTeste};
  if (vincular) headers.authorization = 'Bearer teste.' + btoa(JSON.stringify({session_id:sid})) + '.teste';
  retorno = await edgeIntegrado(new Request('https://exemplo.invalid',{method:'POST',headers,body}));
  assert.equal(retorno.status,indice<3?200:429,await retorno.text());
}
await db.exec('reset role');
console.log('PASS: função Edge e banco compartilham a mesma rajada entre denúncias anônimas e logadas.');
const chaveLogin = 'c'.repeat(64);
const reservaLogin = '12345678-1234-4234-8234-123456789012';
const reservarLogin = async () => (await db.query(
  'select public.reservar_login_protegido($1,$2) as ok',[chaveLogin,reservaLogin]
)).rows[0].ok;
const concluirLogin = async resultado => (await db.query(
  'select public.concluir_login_com_tentativas($1,$2,$3,$4) as restantes',[chaveLogin,reservaLogin,'two@example.invalid',resultado]
)).rows[0].restantes;
for (const [limite,minutos] of [[5,30],[3,60],[3,120],[3,240],[3,240]]) {
  for (let tentativa=0; tentativa<limite; tentativa++) {
    await db.exec('set role service_role');
    assert.equal(await reservarLogin(),true);
    assert.equal(await reservarLogin(),false);
    assert.equal(await concluirLogin('falha'),limite-tentativa-1);
    await db.exec('reset role');
    if (minutos===30 && (tentativa===1 || tentativa===2)) {
      await act(aid,asid,'administrador');
      const contaEmAtencao = (await resumoSeguranca()).contas_em_atencao.find(c=>c.conta===other);
      assert.equal(contaEmAtencao?.falhas_recentes,tentativa===2?3:undefined);
      await db.exec('reset role');
    }
  }
  await db.exec('set role service_role');
  assert.equal(await reservarLogin(),false);
  await db.exec('reset role');
  const {espera} = (await db.query(
    'select round(extract(epoch from bloqueado_ate-now())/60)::int espera from private.protecao_login where chave=$1',[chaveLogin]
  )).rows[0];
  assert.equal(espera,minutos);
  await act(aid,asid,'administrador');
  const resumoComBloqueio = await resumoSeguranca();
  assert.equal(resumoComBloqueio.contas_com_login_bloqueado,1);
  assert.ok(!resumoComBloqueio.contas_em_atencao.some(c=>c.conta===other));
  await db.exec('reset role');
  await db.query("update private.protecao_login set bloqueado_ate=now()-interval '1 second' where chave=$1",[chaveLogin]);
}
await db.exec('set role service_role');
assert.equal(await reservarLogin(),true);
await concluirLogin('sucesso');
await db.exec('reset role');
assert.equal((await db.query('select 1 from private.protecao_login where chave=$1',[chaveLogin])).rows.length,0);
await act(id,sid,'cidadao');
assert.equal((await db.query('select public.meu_alerta_login() as alerta')).rows[0].alerta,null);
await assert.rejects(reservarLogin(),/permission denied/);
await assert.rejects(db.query('select public.alertas_login_administracao()'),/Acesso restrito/);
await act(aid,asid,'administrador');
assert.equal((await resumoSeguranca()).contas_com_login_bloqueado,0);
const eventosLogin = (await db.query('select public.alertas_login_administracao() as eventos')).rows[0].eventos;
assert.equal(eventosLogin.length,1);
assert.equal(eventosLogin[0].falhas,5);
await db.exec('reset role');
// Redefinir a senha desbloqueia; a situação diz quanto falta ou que há tentativa em andamento.
{
  const situacao = async () => (await db.query('select public.situacao_login_protegido($1) as s',[chaveLogin])).rows[0].s;
  await db.exec('set role service_role');
  assert.equal(await reservarLogin(),true);
  const emAndamento = await situacao();
  assert.equal(emAndamento.em_andamento,true);assert.equal(emAndamento.bloqueado_ate,null);
  await concluirLogin('falha');
  for (let i=0;i<4;i++){ assert.equal(await reservarLogin(),true); await concluirLogin('falha'); }
  assert.equal(await reservarLogin(),false);
  const bloqueio = await situacao();
  assert.ok(bloqueio.bloqueado_ate);assert.equal(bloqueio.em_andamento,false);
  await db.exec('reset role');
  assert.equal((await db.query('select conta from private.protecao_login where chave=$1',[chaveLogin])).rows[0].conta,other);
  await db.query("update auth.users set email='outro-email@example.invalid' where id=$1",[other]);
  assert.equal((await db.query('select 1 from private.protecao_login where chave=$1',[chaveLogin])).rows.length,1);
  await db.query("update auth.users set encrypted_password='nova-senha' where id=$1",[other]);
  assert.equal((await db.query('select 1 from private.protecao_login where chave=$1',[chaveLogin])).rows.length,0);
  await db.query("update auth.users set email='two@example.invalid' where id=$1",[other]);
  await db.exec('set role service_role');
  assert.equal(await reservarLogin(),true);
  await concluirLogin('sucesso');
  await db.exec('reset role');
  await act(id,sid,'cidadao');
  await assert.rejects(db.query("select public.situacao_login_protegido('x')"),/permission denied/);
  await db.exec('reset role');
}
console.log('PASS: trocar a senha desbloqueia o login e a situação distingue bloqueio de tentativa em andamento.');
const sessaoOutra = '12345678-1234-4234-8234-123456789013';
await db.query('insert into auth.sessions(id,user_id) values ($1,$2)',[sessaoOutra,other]);
await act(other,sessaoOutra,'cidadao');
const alertaLogin = (await db.query('select public.meu_alerta_login() as alerta')).rows[0].alerta;
assert.equal(alertaLogin.falhas,5);
assert.equal((await db.query('select public.meu_alerta_login($1) as alerta',[alertaLogin.id])).rows[0].alerta,null);
await db.exec('reset role');
console.log('PASS: bloqueio progressivo, reserva concorrente, aviso privado e visibilidade administrativa.');
await db.query('update public.perfis set notif_email=true where id in ($1,$2)',[id,other]);
await db.query('update public.denuncias set latitude=$2,longitude=$3 where id=$1',[legacyId,coordenadas.latitude,coordenadas.longitude]);
await act(oid,osid,'operador');
assert.equal(await relacionar(alvoTriagem,legacyId,true,motivo),true);
const atualizarGrupo = (relato,status,observacao,versao) => db.query(
  'select public.atualizar_status_ocorrencia($1,$2,$3,$4)',[relato,status,observacao,versao]
);
await atualizarGrupo(alvoTriagem,'em_analise','Observação exclusiva do relato principal.',1);
await atualizarGrupo(alvoTriagem,'resolvida','Equipe confirmou que o fogo foi extinto.',2);
await atualizarGrupo(alvoTriagem,'resolvida','Observação posterior só para o principal.',3);
await assert.rejects(atualizarGrupo(legacyId,'em_analise','Versão do relato antes da sincronização.',1),/foi atualizada/);
await db.exec('reset role');

const estadosGrupo = (await db.query(
  'select id,status,versao::int from public.denuncias where id in ($1,$2,$3) order by id',
  [alvoTriagem,legacyId,vizinhaTriagem]
)).rows;
assert.equal(estadosGrupo.find(r=>r.id===alvoTriagem).status,'resolvida');
assert.equal(estadosGrupo.find(r=>r.id===legacyId).status,'resolvida');
assert.equal(estadosGrupo.find(r=>r.id===legacyId).versao,3);
assert.equal(estadosGrupo.find(r=>r.id===vizinhaTriagem).status,'recebida');
const historicoGrupo = (await db.query(
  "select alterado_por,observacao from public.historico_status where denuncia_id=$1 and status_novo='resolvida'",[legacyId]
)).rows;
assert.deepEqual(historicoGrupo,[{alterado_por:oid,observacao:'Situação atualizada a partir do relato principal da mesma ocorrência.'}]);
const avisosGrupo = (await db.query(
  "select denuncia_id,usuario_id from private.avisos_status_email where denuncia_id in ($1,$2) and status_novo='resolvida'",
  [alvoTriagem,legacyId]
)).rows;
assert.equal(avisosGrupo.filter(a=>a.denuncia_id===alvoTriagem && a.usuario_id===id).length,2);
assert.equal(avisosGrupo.filter(a=>a.denuncia_id===legacyId && a.usuario_id===other).length,1);
console.log('PASS: situação do principal se propaga, preserva a observação privada e gera histórico e avisos individuais.');
await act(oid,osid,'operador');
assert.equal(await relacionar(alvoTriagem,vizinhaTriagem,true,motivo),true);
await atualizarGrupo(alvoTriagem,'resolvida','',4);
await db.exec('reset role');
const sincronizados = (await db.query(
  'select id,status,versao::int from public.denuncias where id in ($1,$2)',[alvoTriagem,vizinhaTriagem]
)).rows;
assert.deepEqual(sincronizados.find(r=>r.id===alvoTriagem),{id:alvoTriagem,status:'resolvida',versao:4});
assert.deepEqual(sincronizados.find(r=>r.id===vizinhaTriagem),{id:vizinhaTriagem,status:'resolvida',versao:2});
console.log('PASS: salvar o mesmo status do principal corrige vinculados pendentes sem repetir o histórico do principal.');
const logAuditoria = (await db.query(
  "select id from public.logs_auditoria where registro_id=$1 and dados_anteriores->>'status'='recebida' and dados_novos->>'status'='resolvida'",
  [vizinhaTriagem]
)).rows[0].id;
const logAntigo = (await db.query(
  "insert into public.logs_auditoria(acao,entidade) values ('UPDATE','denuncias') returning id"
)).rows[0].id;
await act(aid,asid,'administrador');
assert.deepEqual((await db.query('select * from public.detalhar_auditoria($1)',[logAuditoria])).rows, [
  {campo:'status',anterior:'recebida',novo:'resolvida',anterior_registrado:true,novo_registrado:true}
]);
assert.deepEqual((await db.query('select * from public.detalhar_auditoria($1)',[logAntigo])).rows, []);
for (const perfil of [[oid,osid,'operador'],[id,sid,'cidadao']]) {
  await act(...perfil);
  assert.deepEqual((await db.query('select * from public.detalhar_auditoria($1)',[logAuditoria])).rows, []);
}
await db.exec('reset role; set role anon');
await assert.rejects(db.query('select * from public.detalhar_auditoria($1)',[logAuditoria]), /permission denied/);
console.log('PASS: auditoria mostra apenas o campo alterado, aceita registros antigos e restringe o comparativo à administração.');
await db.exec("reset role; select set_config('request.jwt.claim.sub','',false)");
const novaConta = '99999999-9999-4999-8999-999999999999';
await db.query(
  "insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values ($1,'cadastro@example.invalid',$2,null)",
  [novaConta,JSON.stringify({nome:'Cadastro Teste',cpf:'12345678909',telefone:'65912345678'})]
);
const eventosCadastro = async () => (await db.query(
  'select id,acao,ator_id,dados_novos from public.logs_auditoria where registro_id=$1 order by acao',[novaConta]
)).rows;
let registrosCadastro = await eventosCadastro();
assert.deepEqual(registrosCadastro.map(({acao,ator_id,dados_novos})=>({acao,ator_id,dados_novos})), [
  {acao:'INSERT',ator_id:null,dados_novos:{evento:'conta_criada',nome:'Cadastro Teste',papel:'cidadao'}}
]);
await db.query('update auth.users set email_confirmed_at=now() where id=$1',[novaConta]);
await db.query("update auth.users set email_confirmed_at=now()+interval '1 second' where id=$1",[novaConta]);
registrosCadastro = await eventosCadastro();
assert.deepEqual(registrosCadastro.map(r=>r.acao),['INSERT','UPDATE']);
const confirmacao = registrosCadastro[1];
assert.deepEqual(confirmacao.dados_novos,{evento:'email_confirmado',nome:'Cadastro Teste',email_confirmado:true});
await act(aid,asid,'administrador');
assert.deepEqual((await db.query('select * from public.detalhar_auditoria($1)',[confirmacao.id])).rows, [
  {campo:'email_confirmado',anterior:false,novo:true,anterior_registrado:true,novo_registrado:true}
]);
await act(id,sid,'cidadao');
assert.deepEqual(await eventosCadastro(),[]);
console.log('PASS: cadastro e confirmação geram eventos administrativos distintos sem CPF ou telefone.');
await db.close();
