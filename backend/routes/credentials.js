const express = require('express');
const { randomUUID } = require('node:crypto');
const { getApps, initializeApp } = require('firebase-admin/app');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { requireWebOrganizer } = require('../middleware/webSession');

const router = express.Router();
const documentId = /^[\w-]{1,128}$/;
const certificateId = /^ORIN-[\da-f-]{36}$/;

async function getVerifiedCredential(id) {
  if (!certificateId.test(id)) return null;
  const firebase = getApps()[0] ?? initializeApp();
  const doc = await getFirestore(firebase).collection('certificates').doc(id).get();
  const data = doc.data();
  if (data?.issuer !== 'orin-v1' || data.revokedAt) return null;
  return {
    certId: id, eventTitle: data.eventTitle, participantName: data.participantName,
    issuedAt: data.issuedAt.toDate().toISOString(),
  };
}

router.post('/:eventId/:userId/issue', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId, userId } = req.params;
  if (![eventId, userId].every(id => documentId.test(id))) return res.sendStatus(400);

  const event = db.collection('events').doc(eventId);
  const registration = event.collection('registrations').doc(userId);
  const profile = db.collection('users').doc(userId);
  const credential = db.collection('certificates').doc(`ORIN-${randomUUID()}`);
  const result = await db.runTransaction(async tx => {
    const [eventDoc, entry, user] = await tx.getAll(event, registration, profile);
    if (eventDoc.get('organizerId') !== actor.uid || !user.exists) return { error: 404 };
    if (eventDoc.get('status') !== 'Completed' || entry.get('status') !== 'Approved' || entry.get('checkedIn') !== true) {
      return { error: 409 };
    }
    const existing = entry.get('certificateId');
    if (existing) return { certId: existing };
    const details = entry.get('formData.registrationData');
    const participantName = [details?.firstName, details?.lastName].filter(Boolean).join(' ') || user.get('displayName');
    const eventTitle = eventDoc.get('title');
    if (typeof participantName !== 'string' || !participantName.trim() || typeof eventTitle !== 'string' || !eventTitle.trim()) {
      return { error: 409 };
    }
    tx.create(credential, {
      certId: credential.id, eventId, userId, eventTitle, participantName,
      organizerId: actor.uid, issuedAt: FieldValue.serverTimestamp(), verified: true, issuer: 'orin-v1',
    });
    tx.update(registration, { certificateId: credential.id });
    tx.create(profile.collection('notifications').doc(), {
      title: 'Certificate issued', message: `Your participation certificate for ${eventTitle} is ready.`,
      eventId, credentialId: credential.id, read: false, createdAt: FieldValue.serverTimestamp(),
    });
    return { certId: credential.id };
  });
  if (result.error) return res.status(result.error).json({ message: 'Credential requires an approved, checked-in participant and a completed event.' });
  return res.json(result);
});

router.post('/:id/revoke', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  if (!certificateId.test(req.params.id)) return res.sendStatus(404);
  const ref = db.collection('certificates').doc(req.params.id);
  const success = await db.runTransaction(async tx => {
    const doc = await tx.get(ref);
    if (doc.get('organizerId') !== actor.uid || doc.get('issuer') !== 'orin-v1') return false;
    if (!doc.get('revokedAt')) tx.update(ref, { revokedAt: FieldValue.serverTimestamp(), revokedBy: actor.uid, verified: false });
    return true;
  });
  return res.sendStatus(success ? 204 : 404);
});

router.get('/:id', async (req, res) => {
  const credential = await getVerifiedCredential(req.params.id);
  if (!credential) return res.sendStatus(404);
  return res.set('Cache-Control', 'no-store').json(credential);
});

router.get('/:id/pdf', async (req, res) => {
  const origin = process.env.ORIN_PUBLIC_WEB_URL;
  if (!origin) return res.sendStatus(503);
  const credential = await getVerifiedCredential(req.params.id);
  if (!credential) return res.sendStatus(404);

  const verifyUrl = new URL(`/verify/${credential.certId}`, origin).href;
  const qr = await QRCode.toBuffer(verifyUrl, { margin: 2, width: 180 });
  const pdf = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 64 });
  res.set('Cache-Control', 'no-store').type('application/pdf').attachment(`${credential.certId}.pdf`);
  pdf.pipe(res);
  pdf.rect(22, 22, pdf.page.width - 44, pdf.page.height - 44).lineWidth(2).stroke('#4c327c');
  pdf.fontSize(18).fillColor('#4c327c').text('ORIN', { align: 'center' });
  pdf.moveDown(1).fontSize(36).text('Certificate of participation', { align: 'center' });
  pdf.moveDown(0.6).fontSize(15).fillColor('#302443').text('Presented to', { align: 'center' });
  pdf.moveDown(0.3).fontSize(28).text(credential.participantName.slice(0, 160), { align: 'center' });
  pdf.moveDown(0.4).fontSize(19).text(credential.eventTitle.slice(0, 160), { align: 'center' });
  pdf.moveDown(0.8).fontSize(11).text(`Issued ${credential.issuedAt.slice(0, 10)}`, { align: 'center' });
  pdf.text(credential.certId, { align: 'center' });
  pdf.image(qr, (pdf.page.width - 74) / 2, 455, { width: 74, link: verifyUrl });
  pdf.end();
});

module.exports = router;
