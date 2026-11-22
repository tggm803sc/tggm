/** Every Play run starts with all authored collectibles visible again. */
export function resetCollectibles(objects = []) {
  const list = Array.isArray(objects) ? objects : [];
  list.forEach((object) => {
    if (!object) return;
    object.visible = true;
    if (object.userData && object.userData.gameRespawnAt !== undefined) object.userData.gameRespawnAt = 0;
  });
  return list;
}

export function collectAuthoredPickups(root) {
  const list = [];
  root?.traverse?.((object) => {
    if (object.userData?.gameTag === 'pickup' && !list.includes(object)) list.push(object);
  });
  return resetCollectibles(list);
}
