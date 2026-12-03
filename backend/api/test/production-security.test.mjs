import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';

// An isolated database prevents production-mode tests from changing shared API fixtures.
const originalDatabase = process.env.PGDATABASE;
const databaseName = `mpp_operations_${process.pid}_${Date.now()}`;
process.env.PGDATABASE = databaseName;
process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'false';
process.env.JWT_SECRET = 'operations-regression-local-secret-32-characters';
process.env.RELEASE_SHA = 'a'.repeat(40);
process.env.S3_ENDPOINT = '';
process.env.NOTIFICATIONS_ENABLED = 'false';
process.env.PAYSTACK_SECRET_KEY = '';
process.env.PAYSTACK_MOCK = 'false';
process.env.SERVICE_OPEN = 'false';
process.env.TEACHER_APPLICATIONS_OPEN = 'false';
process.env.LAUNCH_TEST_PHONES = '';
const require = createRequire(import.meta.url);
const { Client } = require('pg');
const express = require('express');
const { putObject, getObject } = require('../dist/storage.js');
const { pool } = require('../dist/db.js');
const { applyMigrations } = require('../dist/migrations.js');
const { optionalAuth, signJwt } = require('../dist/auth.js');
const { accountRouter } = require('../dist/account.js');
const { api: applicationApi } = require('../dist/routes.js');
const { currentLegalConsent, validateConsentVersion } = require('../dist/consent.js');
const { configurationFingerprint, productionReadiness, productionRouter, launchGate, limitPublicForms, invalidateReadiness } = require('../dist/production.js');
const { createCourseReminders, deliverQueuedNotifications } = require('../dist/notifications.js');
const { runOperationsCycle } = require('../dist/jobs.js');
const { errorHandler } = require('../dist/http.js');
const control = new Client({ database: originalDatabase });
let server, base, sequence = 0, operator, provider, providerUrl, providerStatus = 200;
const messages = [];

async function user(role = 'parent', verified = false) {
  const row = (await pool.query(`INSERT INTO users(full_name,phone,role,phone_verified_at)
    VALUES('Compte de test',$1,$2,CASE WHEN $3 THEN now() ELSE NULL END) RETURNING *`,
  [`+998701${String(++sequence).padStart(6,'0')}`, role, verified])).rows[0];
  return { ...row, token: signJwt(row.id, role) };
}
async function request(path, who, body, method = 'POST') {
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json',
    ...(who ? { Authorization: `Bearer ${who.token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json(), headers: response.headers };
}
async function notify(owner, icon = 'calendar') {
  return (await pool.query(`INSERT INTO notifications(user_id,icon,accent,text,time_ago,section)
    VALUES($1,$2,'green','Enfant et informations privées ne devant jamais être envoyés','Maintenant','today') RETURNING id`, [owner.id,icon])).rows[0].id;
}

before(async () => {
  await control.connect(); await control.query(`CREATE DATABASE "${databaseName}"`);
  await applyMigrations();
  operator = await user('admin');
  const app = express();
  app.use(limitPublicForms); app.use(express.json()); app.use(optionalAuth);
  app.use('/api', productionRouter, launchGate, accountRouter);
  for (const path of ['/auth/signup','/bookings','/needs/public','/teacher-applications']) {
    app.post('/api' + path, (_req, res) => res.json({ reachedHandler: true }));
  }
  app.use('/api', applicationApi);
  app.use('/intake', applicationApi);
  app.use(errorHandler);
  server = http.createServer(app);
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  provider = http.createServer(async (req, res) => {
    const chunks = []; for await (const part of req) chunks.push(part);
    messages.push({ path: req.url, body: JSON.parse(Buffer.concat(chunks).toString()) });
    res.writeHead(providerStatus, { 'Content-Type': 'application/json' }); res.end('{}');
  });
  await new Promise(resolve => provider.listen(0,'127.0.0.1',resolve));
  providerUrl = `http://127.0.0.1:${provider.address().port}`;
  process.env.OTP_WHATSAPP_BASE_URL = providerUrl;
  process.env.OTP_WHATSAPP_SESSION_ID = 'local-regression';
  for (const [key,value] of Object.entries({ otp_enabled: 'true', otp_whatsapp_enabled: 'true',
    otp_whatsapp_api_key: 'local-only-key' })) {
    await pool.query(`INSERT INTO app_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`, [key,value]);
  }
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (provider) await new Promise(resolve => provider.close(resolve));
  await pool.end();
  await control.query(`DROP DATABASE IF EXISTS "${databaseName}"`); await control.end();
});

test('ouverture : les variantes de casse et slash restent fermées, sans bloquer les droits du compte', async () => {
  process.env.NODE_ENV = 'production'; invalidateReadiness();
  for (const path of ['/api/AUTH/SIGNUP/', '/api/BOOKINGS', '/api/Teacher-Applications/']) {
    const response = await request(path, undefined, { phone: '+998701999999' });
    assert.equal(response.status,503,path); assert.equal(response.body.error,'service_not_open');
  }
  const owner = await user();
  assert.equal((await request('/api/account/export',owner,undefined,'GET')).status,200);
  process.env.LAUNCH_TEST_PHONES = owner.phone;
  assert.equal((await request('/api/auth/signup',undefined,{ phone: owner.phone })).status,200);
  assert.equal((await request('/api/auth/signup',undefined,{ phone: '+998701999998' })).status,503);
  // A rehearsal account still has to accept the current documents before booking.
  assert.equal((await request('/api/BOOKINGS/',owner,{})).body.error,'consent_required');
  process.env.LAUNCH_TEST_PHONES = ''; process.env.NODE_ENV = 'test';
});

test('formulaires publics : cinq requêtes au maximum malgré une rafale concurrente et la casse', async () => {
  await pool.query('DELETE FROM public_form_quotas');
  process.env.PUBLIC_FORM_RATE_LIMIT_ENABLED = 'true';
  const responses = await Promise.all(Array.from({length:12},(_,i) => request(
    i % 2 ? '/api/Teacher-Applications/' : '/api/teacher-applications',undefined,{})));
  assert.equal(responses.filter(r=>r.status===200).length,5);
  assert.equal(responses.filter(r=>r.status===429).length,7);
  assert.ok(responses.filter(r=>r.status===429).every(r=>Number(r.headers.get('retry-after'))>0));
  const rows = (await pool.query('SELECT ip_hash,purpose,count FROM public_form_quotas')).rows;
  assert.equal(rows.length,1); assert.equal(rows[0].count,12); assert.match(rows[0].ip_hash,/^[a-f0-9]{64}$/);
  assert.equal(rows[0].purpose,'/api/teacher-applications');
  assert.equal((await request('/api/needs/public',undefined,{})).status,200,'quotas indépendants par formulaire');
  process.env.PUBLIC_FORM_RATE_LIMIT_ENABLED = 'false';
});

test('preuves de recette : même SHA ne suffit pas après une modification de configuration', async () => {
  const result = await request('/api/admin/production-checks/provider_e2e',operator,{ evidence: 'Recette locale documentée pour ce test uniquement.' });
  assert.equal(result.status,200);
  assert.equal(result.body.checks.find(c=>c.key==='provider_e2e').ok,true);
  assert.ok(!JSON.stringify(result.body).includes('local-only-key'));
  const initial = await configurationFingerprint();
  process.env.SERVICE_OPEN = 'true';
  assert.equal(await configurationFingerprint(),initial,'ouvrir ne rend pas la validation caduque');
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_local_different_configuration';
  assert.notEqual(await configurationFingerprint(),initial);
  assert.equal((await productionReadiness()).checks.find(c=>c.key==='provider_e2e').ok,false);
  process.env.PAYSTACK_SECRET_KEY = ''; process.env.SERVICE_OPEN = 'false';
  assert.equal((await productionReadiness()).checks.find(c=>c.key==='provider_e2e').ok,true);
  process.env.RELEASE_SHA = 'b'.repeat(40);
  assert.equal((await productionReadiness()).checks.find(c=>c.key==='provider_e2e').ok,false);
  process.env.RELEASE_SHA = 'a'.repeat(40);
  await request('/api/admin/operations-settings',operator,{refund_policy:'Politique locale renseignée'},'PUT');
  await request('/api/admin/production-checks/legal_review',operator,{evidence:'Vérification locale du maintien des valeurs inchangées.'});
  await request('/api/admin/operations-settings',operator,{refund_policy:'Politique locale renseignée'},'PUT');
  assert.equal((await productionReadiness()).checks.find(c=>c.key==='legal_review').ok,true,'renvoyer la même valeur ne ferme pas le service');
  await request('/api/admin/operations-settings',operator,{refund_policy:'Politique locale modifiée'},'PUT');
  assert.equal((await productionReadiness()).checks.find(c=>c.key==='legal_review').ok,false);
});

test('catalogue public : un professeur de démonstration ne figure pas dans les parcours réels', async () => {
  const profiles = (await pool.query(`INSERT INTO teachers(initials,name,subjects,rating,reviews_count,location,price_per_hour)
    VALUES ('KN','Koffi N''Guessan','Mathématiques',4.9,128,'Abidjan',5000),
      ('AA','Professeur validé','Mathématiques',0,0,'Abidjan',5000) RETURNING id`)).rows;
  for (const profile of profiles) {
    const owner = await user('teacher',true);
    await pool.query('UPDATE users SET teacher_id=$1 WHERE id=$2',[profile.id,owner.id]);
  }
  await pool.query(`INSERT INTO reviews(teacher_id,author_initials,author_name,rating,time_ago,text)
    VALUES ($1,'FB','Fatou B.',5,'il y a 2 semaines','Historique de démonstration')`,[profiles[1].id]);
  const catalogue = await request('/api/teachers',undefined,undefined,'GET');
  assert.equal(catalogue.status,200);
  const ids = catalogue.body.map(teacher=>teacher.id);
  assert.ok(ids.includes(profiles[1].id));
  assert.ok(!ids.includes(profiles[0].id));
  assert.equal((await request('/api/teachers/'+profiles[0].id,undefined,undefined,'GET')).status,404);
  assert.deepEqual((await request('/api/teachers/'+profiles[1].id,undefined,undefined,'GET')).body.reviews,[]);
});

test('consentement : fichier révisé sans changement de version, ancien accord refusé, archive consultable', async () => {
  process.env.NODE_ENV = 'production';
  const unavailable = await request('/api/auth/otp-channels',undefined,undefined,'GET');
  assert.equal(unavailable.status,200);
  assert.equal(unavailable.body.whatsapp,true,'la connexion reste disponible');
  assert.equal(unavailable.body.consentVersion,null);
  const firstKey = `legal/${databaseName}-1.pdf`;
  const secondKey = `legal/${databaseName}-2.pdf`;
  await putObject(firstKey,Buffer.from('%PDF-1.4\nInitial'),'application/pdf');
  await putObject(secondKey,Buffer.from('%PDF-1.4\nNouvelle rédaction'),'application/pdf');
  await pool.query("UPDATE legal_documents SET version='2026-10',storage_key=$1,mime_type='application/pdf' WHERE slug IN ('cgu','confidentialite')",[firstKey]);
  const first = await currentLegalConsent(); const owner = await user();
  assert.equal((await request('/api/auth/otp-channels',undefined,undefined,'GET')).body.consentVersion,first.version);
  assert.equal((await request('/api/account/consent',owner,{consent:true,consentVersion:first.version})).body.accepted,true);
  const original = (await pool.query("SELECT revision_id FROM legal_documents WHERE slug='cgu'")).rows[0].revision_id;
  await pool.query("UPDATE legal_documents SET storage_key=$1 WHERE slug='cgu'",[secondKey]);
  const second = await currentLegalConsent(); assert.notEqual(second.version,first.version);
  await assert.rejects(validateConsentVersion(first.version),{code:'consent_version_changed'});
  assert.equal((await request('/api/account/consent',owner,undefined,'GET')).body.accepted,false);
  assert.equal((await request('/api/account/consent',owner,{consent:true,consentVersion:first.version})).status,409);
  const archived = (await pool.query("SELECT storage_key FROM legal_document_versions WHERE slug='cgu' AND revision_id=$1",[original])).rows[0];
  assert.equal(await (await getObject(archived.storage_key)).Body.transformToString(),'%PDF-1.4\nInitial');
  assert.equal((await request('/api/account/consent',owner,{consent:true,consentVersion:second.version})).body.accepted,true);
  const receipts = (await pool.query('SELECT consent_version,legal_revisions FROM account_consent_receipts WHERE user_id=$1 ORDER BY id',[owner.id])).rows;
  assert.deepEqual(receipts.map(row=>row.consent_version),[first.version,second.version]);
  assert.equal(receipts[0].legal_revisions.find(doc=>doc.slug==='cgu').revisionId,original);
  assert.equal((await request('/api/account/export',owner,undefined,'GET')).body.consentReceipts.length,2);
  const student = await user('student');
  assert.equal((await request('/api/account/consent',student,{consent:true,consentVersion:second.version})).body.error,'parental_consent_required');
  assert.equal((await request('/api/account/consent',student,{consent:true,consentVersion:second.version,parentalConsent:true})).status,200);
  process.env.NODE_ENV = 'test';
});

test('notifications : destination vérifiée, aucune promotion, retrait des préférences avant envoi', async () => {
  const unverified = await user(), verified = await user('parent',true);
  assert.equal((await pool.query('SELECT notifications_whatsapp FROM users WHERE id=$1', [verified.id])).rows[0].notifications_whatsapp, false);
  await pool.query('UPDATE users SET notifications_whatsapp=true WHERE id=ANY($1::int[])', [[unverified.id, verified.id]]);
  await notify(unverified); await notify(verified,'gift');
  const id = await notify(verified);
  const deliveries = (await pool.query('SELECT * FROM notification_deliveries')).rows;
  assert.equal(deliveries.length,1); assert.equal(deliveries[0].notification_id,id);
  await pool.query('UPDATE users SET notifications_whatsapp=false WHERE id=$1',[verified.id]);
  process.env.NOTIFICATIONS_ENABLED = 'true';
  const before = messages.length;
  const result = await deliverQueuedNotifications();
  assert.equal(result.skipped,1); assert.equal(messages.length,before);
  process.env.NOTIFICATIONS_ENABLED = 'false';
});

test('notifications : envoi générique, échec repris durablement et abandon borné', async () => {
  const owner = await user('parent',true);
  await pool.query('UPDATE users SET notifications_whatsapp=true WHERE id=$1', [owner.id]);
  const id = await notify(owner);
  process.env.NOTIFICATIONS_ENABLED = 'true'; providerStatus = 503;
  let result = await deliverQueuedNotifications(); assert.equal(result.failed,1);
  let row = (await pool.query('SELECT * FROM notification_deliveries WHERE notification_id=$1',[id])).rows[0];
  assert.equal(row.status,'queued'); assert.equal(row.attempts,1); assert.equal(row.lease_until,null);
  assert.ok(new Date(row.next_attempt_at)>new Date());
  assert.ok(!messages.at(-1).body.text.includes('Enfant'));
  await pool.query("UPDATE notification_deliveries SET next_attempt_at=now(),attempts=4 WHERE notification_id=$1",[id]);
  result = await deliverQueuedNotifications(); assert.equal(result.failed,1);
  row = (await pool.query('SELECT * FROM notification_deliveries WHERE notification_id=$1',[id])).rows[0];
  assert.equal(row.status,'failed'); assert.equal(row.attempts,5);
  providerStatus = 200; const second = await notify(owner);
  assert.equal((await deliverQueuedNotifications()).sent,1);
  assert.equal((await pool.query('SELECT status FROM notification_deliveries WHERE notification_id=$1',[second])).rows[0].status,'sent');
  assert.equal((await deliverQueuedNotifications()).sent,0,'une livraison confirmée n’est pas répétée');
  process.env.NOTIFICATIONS_ENABLED = 'false';
});

test('rappels : concurrence sans doublon, nouveau rappel après report effectif', async () => {
  const parent = await user(), teacherUser = await user('teacher');
  const consent = await currentLegalConsent();
  await request('/api/account/consent',parent,{consent:true,consentVersion:consent.version});
  const teacher = (await pool.query("INSERT INTO teachers(initials,name,subjects,location,price_per_hour,rating,reviews_count) VALUES('TT','Prof test','Maths','Abidjan',5000,0,0) RETURNING id")).rows[0];
  await pool.query('UPDATE users SET teacher_id=$1 WHERE id=$2',[teacher.id,teacherUser.id]);
  const course = (await pool.query(`INSERT INTO courses(user_id,teacher_id,teacher_name,subject,level,day_label,day_num,time,duration,
    format,price,status,lifecycle_status,payment_status,accepted,starts_at)
    VALUES($1,$2,'Prof test','Maths','3e','SAM','12','12h','1h','home',5000,'upcoming','scheduled','paid',true,now()+interval '30 minutes') RETURNING id`,[parent.id,teacher.id])).rows[0];
  const totals = await Promise.all([createCourseReminders(),createCourseReminders()]);
  assert.equal((await pool.query('SELECT consent_version FROM courses WHERE id=$1',[course.id])).rows[0].consent_version,consent.version);
  assert.equal(totals.reduce((a,b)=>a+b,0),2);
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM course_reminders WHERE course_id=$1',[course.id])).rows[0].count,2);
  await pool.query("UPDATE courses SET starts_at=starts_at+interval '5 minutes' WHERE id=$1",[course.id]);
  assert.equal(await createCourseReminders(),2);
  assert.equal(await createCourseReminders(),0);
});

test('worker : une erreur de stockage invalide le cycle puis une reprise rétablit son état', async () => {
  await pool.query("INSERT INTO storage_deletion_queue(storage_key) VALUES('local-regression/unavailable.pdf')");
  await runOperationsCycle();
  let state = (await pool.query("SELECT last_error,last_success_at FROM worker_heartbeats WHERE worker='operations'")).rows[0];
  assert.match(state.last_error,/storage_cleanup/); assert.equal(state.last_success_at,null);
  await pool.query("DELETE FROM storage_deletion_queue WHERE storage_key='local-regression/unavailable.pdf'");
  await runOperationsCycle();
  state = (await pool.query("SELECT last_error,last_success_at FROM worker_heartbeats WHERE worker='operations'")).rows[0];
  assert.equal(state.last_error,null); assert.ok(state.last_success_at);
});

test('messagerie : conversation privée, reprise idempotente et lecture après annulation', async () => {
  process.env.MESSAGING_ENABLED = 'true';
  try {
    const parent = await user(), outside = await user(), teacherUser = await user('teacher');
    const teacher = (await pool.query("INSERT INTO teachers(initials,name,subjects,location,price_per_hour,rating,reviews_count) VALUES('MC','Prof test','Maths','Abidjan',5000,0,0) RETURNING id")).rows[0];
    await pool.query('UPDATE users SET teacher_id=$1 WHERE id=$2',[teacher.id,teacherUser.id]);
    const course = (await pool.query(`INSERT INTO courses(user_id,teacher_id,teacher_name,subject,level,day_label,day_num,time,duration,
      format,price,status,lifecycle_status,payment_status,accepted)
      VALUES($1,$2,'Prof test','Maths','3e','SAM','12','12h','1h','home',5000,'upcoming','scheduled','pending',true) RETURNING id`,[parent.id,teacher.id])).rows[0];
    const path = `/api/courses/${course.id}/messages`;
    for (const account of [outside, operator]) assert.equal((await request(path,account,undefined,'GET')).status,404);
    const body = { body:'Créneau confirmé', idempotencyKey:'local-messaging-test-1234' };
    const attempts = await Promise.all([request(path,parent,body),request(path,parent,body)]);
    assert.deepEqual(attempts.map(r => r.status),[201,201]);
    assert.equal(attempts[0].body.id,attempts[1].body.id);
    assert.equal((await request(path,parent,{ ...body, body:'Texte modifié' })).status,409);
    const received = (await request(path,teacherUser,undefined,'GET')).body;
    assert.equal(received.messages.length,1);
    assert.equal(received.messages[0].body,body.body);
    assert.equal(received.messages[0].mine,false);
    const notices = (await pool.query("SELECT text FROM notifications WHERE user_id=$1 AND icon='chat'",[teacherUser.id])).rows;
    assert.equal(notices.length,1);
    assert.ok(!notices[0].text.includes(body.body));
    await pool.query("UPDATE courses SET lifecycle_status='cancelled' WHERE id=$1",[course.id]);
    assert.equal((await request(path,parent,{ ...body,idempotencyKey:'local-messaging-test-5678' })).status,409);
    assert.equal((await request(path,teacherUser,undefined,'GET')).body.canSend,false);
  } finally {
    process.env.MESSAGING_ENABLED = 'false';
  }
});

test('parrainage : comptes vérifiés et une seule attribution même en cas de concurrence', async () => {
  process.env.REFERRALS_ENABLED = 'true';
  try {
    const sponsor = await user('parent',true), other = await user('parent',true);
    const referred = await user('parent',true), unverified = await user();
    assert.equal((await request('/api/referral/code',unverified)).status,409);
    const codes = await Promise.all([request('/api/referral/code',sponsor),request('/api/referral/code',sponsor)]);
    const { code } = codes[0].body;
    assert.match(code,/^[0-9A-F]{16}$/);
    assert.equal(codes[1].body.code,code);
    assert.equal((await request('/api/referral/redeem',sponsor,{ code })).status,400);
    assert.equal((await request('/api/referral/redeem',unverified,{ code })).status,409);
    const claims = await Promise.all([request('/api/referral/redeem',referred,{ code }),request('/api/referral/redeem',referred,{ code })]);
    assert.ok(claims.every(result => result.status === 200 && result.body.redeemed));
    const alternate = (await request('/api/referral/code',other)).body.code;
    assert.equal((await request('/api/referral/redeem',referred,{ code:alternate })).status,409);
    const summary = (await request('/api/referral',sponsor,undefined,'GET')).body;
    assert.equal(summary.referred,1);
    assert.equal(summary.earned,0);
  } finally {
    process.env.REFERRALS_ENABLED = 'false';
  }
});

test('commandes : la publication filtre le catalogue et une place ne peut pas être vendue deux fois', async () => {
  process.env.GROUPS_ENABLED = 'true';
  try {
    const first = await user('parent',true), second = await user('student',true);
    const group = (await pool.query(`INSERT INTO group_courses(tag,tag_accent,title,detail,price,capacity,delivery_notes)
      VALUES('TEST','green','Groupe de recette','Une seule place',0,1,'Information réservée aux inscrits') RETURNING id`)).rows[0];
    const byId = `/api/groups/${group.id}`;
    assert.equal((await request(byId,undefined,undefined,'GET')).status,404);
    assert.equal((await request(`/api/admin/groups/${group.id}/publication`,operator,{ published:true },'PUT')).status,200);
    const payload = {type:'group',productId:group.id};
    const [a,b] = await Promise.all([request('/api/commerce/orders',first,payload),request('/api/commerce/orders',second,payload)]);
    assert.deepEqual([a.status,b.status].sort(),[200,409]);
    const [winner,loser,order] = a.status === 200 ? [first,second,a.body] : [second,first,b.body];
    assert.equal(order.status,'confirmed');
    assert.equal(order.deliveryNotes,'Information réservée aux inscrits');
    assert.equal((await request(byId,undefined,undefined,'GET')).body.delivery_notes,undefined);
    assert.equal((await request('/api/commerce/orders',winner,payload)).body.id,order.id);
    assert.equal((await request('/api/commerce/orders/' + order.id,loser,undefined,'GET')).status,404);
    assert.equal((await request(byId,undefined,undefined,'GET')).body.places_left,0);
    assert.equal((await request(`/api/admin/groups/${group.id}`,operator,{capacity:0},'PUT')).status,409);
  } finally {
    process.env.GROUPS_ENABLED = 'false';
  }
});

test('formule : activation à durée définie, groupe inclus et droits après expiration', async () => {
  process.env.GROUPS_ENABLED = 'true';
  process.env.SUBSCRIPTIONS_ENABLED = 'true';
  try {
    const parent = await user('parent',true), second = await user('parent',true);
    const created = await request('/api/admin/subscription/plans',operator,{name:'Formule de recette',detail:'Un groupe inclus',price:0,durationDays:30});
    assert.equal(created.status,201);
    const plan = created.body;
    assert.ok(!(await request('/api/subscription/plans',undefined,undefined,'GET')).body.some(row => row.id === plan.id));
    assert.equal((await request(`/api/admin/subscription/plans/${plan.id}/publication`,operator,{published:true},'PUT')).status,200);
    const group = (await pool.query(`INSERT INTO group_courses(tag,tag_accent,title,detail,price,capacity,published,subscription_plan_id)
      VALUES('TEST','green','Groupe de formule','Groupe inclus',0,2,true,$1) RETURNING id`,[plan.id])).rows[0];
    const groupBody = {type:'group',productId:group.id};
    const planBody = {type:'subscription',productId:plan.id};
    assert.equal((await request('/api/commerce/orders',parent,groupBody)).body.error,'subscription_required');
    const subscription = (await request('/api/commerce/orders',parent,planBody)).body;
    assert.equal(subscription.status,'confirmed');
    assert.ok(Date.parse(subscription.validUntil) > Date.now() + 29*86400_000);
    assert.equal((await request('/api/subscription/mine',parent,undefined,'GET')).body.plan,plan.name);
    assert.equal((await request('/api/commerce/orders',parent,groupBody)).body.status,'confirmed');
    await request('/api/commerce/orders',second,planBody);
    await pool.query("UPDATE commerce_orders SET valid_until=now()-interval '1 day' WHERE user_id=$1 AND plan_id=$2",[second.id,plan.id]);
    assert.equal((await request('/api/subscription/mine',second,undefined,'GET')).body.status,'inactive');
    assert.equal((await request('/api/commerce/orders',second,groupBody)).body.error,'subscription_required');
  } finally {
    process.env.GROUPS_ENABLED = 'false';
    process.env.SUBSCRIPTIONS_ENABLED = 'false';
  }
});

test('Paystack : aucune offre payante sans prestataire et aucun droit sans preuve correspondante', async () => {
  process.env.SUBSCRIPTIONS_ENABLED = 'true';
  const { settleCommercePaystack } = require('../dist/commerce.js');
  try {
    const parent = await user('parent',true);
    const { id: planId } = (await pool.query(`INSERT INTO subscription_plans(name,detail,price,duration_days,published)
      VALUES('Formule payante','Accès de recette',5000,30,true) RETURNING id`)).rows[0];
    const payload = {type:'subscription',productId:planId,provider:'paystack',email:'facturation@example.test'};
    assert.equal((await request('/api/commerce/orders',parent,payload)).status,503);
    process.env.PAYSTACK_SECRET_KEY = 'sk_test_local_proof_only';
    const { randomUUID } = await import('node:crypto');
    const id = randomUUID(), reference = 'mpp-order-' + id;
    await pool.query(`INSERT INTO commerce_orders(id,user_id,plan_id,title,duration_days,amount,status,reference,provider,expires_at)
      VALUES($1,$2,$3,'Formule payante',30,5000,'pending',$4,'paystack',now()+interval '20 minutes')`,[id,parent.id,planId,reference]);
    const proof = { reference, status:'success', domain:'test', currency:'XOF', amount:500000 };
    for (const mismatch of [{ status:'pending' }, { domain:'live' }, { amount:20 }, { currency:'EUR' }]) {
      await settleCommercePaystack(reference,{ ...proof,...mismatch });
      assert.equal((await request('/api/commerce/orders/' + id,parent,undefined,'GET')).body.status,'pending');
    }
    await Promise.all([settleCommercePaystack(reference,proof),settleCommercePaystack(reference,proof)]);
    assert.equal((await request('/api/commerce/orders/' + id,parent,undefined,'GET')).body.status,'confirmed');

    const late = randomUUID(), lateReference = 'mpp-order-' + late;
    await pool.query(`INSERT INTO commerce_orders(id,user_id,plan_id,title,duration_days,amount,status,reference,provider,expires_at)
      VALUES($1,$2,$3,'Formule payante',30,5000,'pending',$4,'paystack',now()-interval '1 minute')`,[late,parent.id,planId,lateReference]);
    await settleCommercePaystack(lateReference,{ ...proof, reference:lateReference });
    const state = (await request('/api/commerce/orders/' + late,parent,undefined,'GET')).body;
    assert.equal(state.status,'review');
    assert.equal(state.validUntil,null);
  } finally {
    process.env.SUBSCRIPTIONS_ENABLED = 'false';
    process.env.PAYSTACK_SECRET_KEY = '';
  }
});

test('PI-SPI : seule une preuve irrévocable concordante crédite le bon commerçant', () => {
  const { validPiSpiProof } = require('../dist/pispi.js');
  const merchant = '41235678-abcd-45ef-a123-1234567890ab', tx = 'd45612378abcd4569';
  const demand = { statut:'IRREVOCABLE', end2endId:'ESNB00120230221103000KXvozkpNvhUk9e', montant:2000, payeAlias:merchant, txId:tx };
  const receipt = { ...demand, txId:'avis-paiement' };
  assert.equal(validPiSpiProof(demand,receipt,tx,2000,merchant),true);
  for (const changed of [{ statut:'ENVOYE' }, { montant:2500 }, { payeAlias:'autre' }, { end2endId:'autre' }]) {
    assert.equal(validPiSpiProof(demand,{ ...receipt,...changed },tx,2000,merchant),false);
  }
  assert.equal(validPiSpiProof({ ...demand, txId:'autre' },receipt,tx,2000,merchant),false);
});

test('candidatures : lancement indépendant avec documents consultables et consentement versionné', async () => {
  const previousEnvironment = process.env.APP_ENV;
  process.env.NODE_ENV = 'production';
  process.env.APP_ENV = 'production';
  process.env.TEACHER_APPLICATIONS_OPEN = 'true';
  const capabilities = async () => (await request('/api/capabilities', undefined, undefined, 'GET')).body;
  const postApplication = (body) => request('/intake/teacher-applications', undefined, body);
  const documentKey = `legal/${databaseName}-intake.pdf`;
  try {
    invalidateReadiness();
    assert.equal((await capabilities()).teacherApplicationsOpen, false, 'les documents et coordonnées sont requis');
    assert.equal((await postApplication({})).status, 503);

    await pool.query("UPDATE legal_documents SET version='2026-12',storage_key=$1,mime_type='application/pdf'", [documentKey]);
    for (const [key, value] of Object.entries({
      contact_email: 'support@monprofperso.test', contact_phone: '+2250700000000',
      operations_company_name: 'Exploitant local', operations_company_address: 'Adresse de recette',
      operations_hosting_location: 'Serveur de recette', operations_retention_policy: 'Durée de conservation de recette',
      operations_privacy_email: 'confidentialite@monprofperso.test',
    })) {
      await pool.query(`INSERT INTO app_settings(key,value) VALUES($1,$2)
        ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`, [key, value]);
    }
    invalidateReadiness();
    assert.equal((await capabilities()).teacherApplicationsOpen, false, 'une référence de PDF absente du bucket ne suffit pas');
    await putObject(documentKey, Buffer.from('%PDF-1.4\nDocument de recette'), 'application/pdf');
    invalidateReadiness();
    const state = await capabilities();
    assert.equal(state.teacherApplicationsOpen, true);
    assert.equal(state.serviceOpen, false);
    assert.equal(state.paystackCheckout, false);
    for (const path of ['/auth/signup', '/bookings', '/needs/public', '/payments/charge-mobile']) {
      const response = await request('/intake' + path, undefined, {});
      assert.equal(response.status, 503, path);
      assert.equal(response.body.error, 'service_not_open');
    }

    const { version } = await currentLegalConsent();
    const body = { fullName: 'Candidature de recette', phone: '+2250700123456', subjects: 'Mathématiques',
      levels: ['Collège'], consent: true, consentVersion: version };
    assert.equal((await postApplication({ ...body, consent: false })).status, 400);
    assert.equal((await postApplication({ ...body, consentVersion: 'ancienne-version' })).status, 409);
    const created = await postApplication(body);
    assert.equal(created.status, 201);
    assert.equal((await pool.query('SELECT consent_version FROM teacher_applications WHERE id=$1', [created.body.id]))
      .rows[0].consent_version, version);

    process.env.TEACHER_APPLICATIONS_OPEN = 'false';
    assert.equal((await capabilities()).teacherApplicationsOpen, false);
    assert.equal((await postApplication(body)).status, 503);
  } finally {
    process.env.TEACHER_APPLICATIONS_OPEN = 'false';
    process.env.NODE_ENV = 'test';
    if (previousEnvironment === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = previousEnvironment;
    invalidateReadiness();
  }
});
