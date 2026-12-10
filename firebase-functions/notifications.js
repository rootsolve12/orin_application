const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');

initializeApp();

exports.sendAndroidNotification = onDocumentCreated('users/{uid}/notifications/{notificationId}', async event => {
  const devices = await getFirestore().collection('pushDevices')
    .where('uid', '==', event.params.uid).limit(10).get();
  if (devices.empty) return;

  // Leave account and event details in the authenticated activity screen.
  const result = await getMessaging().sendEachForMulticast({
    tokens: devices.docs.map(device => device.get('token')),
    notification: { title: 'ORIN', body: 'You have a new update in Activity.' },
    android: {
      notification: { channelId: 'orin_activity', tag: event.params.notificationId },
    },
  });
  await Promise.all(result.responses.map((response, index) => {
    if (!['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(response.error?.code)) return;
    const device = devices.docs[index];
    return device.ref.delete({ lastUpdateTime: device.updateTime }).catch(error => {
      if (error.code !== 9 && error.code !== 5) throw error;
    });
  }));
});
