function collegePolicyKey(name) {
  return typeof name === 'string' && name.length >= 3 && name.length <= 160 && !name.includes('/')
    ? name : null;
}

async function collegeSuspended(db, institution) {
  const key = collegePolicyKey(institution);
  if (!key) return false;
  return (await db.collection('collegePolicies').doc(key).get()).get('suspended') === true;
}

module.exports = { collegePolicyKey, collegeSuspended };
