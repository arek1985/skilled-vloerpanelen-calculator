export function calculatePanels({ rooms, pack, reserve }) {
  const invalidRooms = rooms.map(({ length, width, omit }) => {
    const invalid = [];
    if (!Number.isFinite(length) || length <= 0) invalid.push('length');
    if (!Number.isFinite(width) || width <= 0) invalid.push('width');
    if (!Number.isFinite(omit) || omit < 0 || (invalid.length === 0 && omit >= length * width)) invalid.push('omit');
    return invalid;
  });
  const invalidMaterial = [];
  if (!Number.isFinite(pack) || pack <= 0) invalidMaterial.push('pack');
  if (!Number.isFinite(reserve) || reserve < 0 || reserve > 100) invalidMaterial.push('reserve');

  if (rooms.length === 0 || invalidRooms.some(fields => fields.length) || invalidMaterial.length) {
    const badDeduction = invalidRooms.some(fields => fields.includes('omit'));
    const error = badDeduction ? 'Aftrek moet tussen nul en het oppervlak van de kamer liggen.' :
      'Controleer de gemarkeerde waarden. De snijreserve kan 0 tot 100% zijn.';
    return { invalidRooms, invalidMaterial, error };
  }

  const net = rooms.reduce((sum, { length, width, omit }) => sum + (length * width - omit), 0);
  const needed = net * (1 + reserve / 100);
  const exactPacks = needed / pack;
  if (!Number.isFinite(exactPacks) || exactPacks <= 0 || exactPacks > 1e9) {
    return { invalidRooms, invalidMaterial, error: 'Controleer de kamerafmetingen en het oppervlak per pak.' };
  }
  const packs = Math.max(1, Math.ceil(Number(exactPacks.toPrecision(14))));
  return { invalidRooms, invalidMaterial, net, needed, packs, ordered: packs * pack };
}

function parseValue(value, blank) {
  const trimmed = value.trim().replace(',', '.');
  if (!trimmed) return blank;
  return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(trimmed) ? Number(trimmed) : NaN;
}

if (typeof document !== 'undefined') {
  const byId = id => document.getElementById(id);
  const form = byId('floor-calculator');
  const roomList = byId('rooms');
  const addButton = byId('add-room');
  const roomTemplate = byId('room-template');
  const rooms = [];
  const limit = 12;
  const nl = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 });
  const material = { pack: byId('pack'), reserve: byId('reserve') };
  const details = ['net', 'needed', 'ordered'];

  function valuesOf(fields) {
    return Object.fromEntries(Object.entries(fields).map(([key, input]) => {
      const blank = key === 'omit' || key === 'reserve' ? 0 : NaN;
      return [key, parseValue(input.value, blank)];
    }));
  }

  function markInvalid(fields, invalid) {
    for (const [key, input] of Object.entries(fields)) {
      if (invalid.includes(key)) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
  }

  function update() {
    const settings = valuesOf(material);
    const result = calculatePanels({ rooms: rooms.map(room => valuesOf(room.fields)), ...settings });
    rooms.forEach(({ fields }, index) => markInvalid(fields, result.invalidRooms[index]));
    markInvalid(material, result.invalidMaterial);

    byId('packs').textContent = result.error ? '—' : nl.format(result.packs);
    byId('pack-label').textContent = result.packs === 1 ? ' pak' : ' pakken';
    byId('status').classList.toggle('is-error', Boolean(result.error));
    byId('status').textContent = result.error ?? `Afgerond naar boven, inclusief ${nl.format(settings.reserve)}% snijreserve.`;
    for (const key of details) byId(key).textContent = result.error ? '—' : `${nl.format(result[key])} m²`;
  }

  function syncRows() {
    addButton.disabled = rooms.length >= limit;
    rooms.forEach(({ row, remove }, index) => {
      row.querySelector('legend').textContent = `Kamer ${index + 1}`;
      remove.setAttribute('aria-label', `Kamer ${index + 1} verwijderen`);
      remove.hidden = rooms.length < 2;
    });
  }

  function appendRoom(initialValues, focus) {
    if (rooms.length >= limit) return;
    const row = roomTemplate.content.firstElementChild.cloneNode(true);
    const fields = Object.fromEntries([...row.querySelectorAll('[data-field]')].map((label, index) => {
      const input = label.querySelector('input');
      input.value = initialValues[index];
      return [label.dataset.field, input];
    }));
    const remove = row.querySelector('.remove');
    const room = { row, fields, remove };
    remove.addEventListener('click', () => {
      const index = rooms.indexOf(room);
      rooms.splice(index, 1);
      row.remove();
      syncRows();
      update();
      (rooms[index]?.fields.length ?? addButton).focus();
    });
    roomList.append(row);
    rooms.push(room);
    syncRows();
    update();
    if (focus) fields.length.focus();
  }

  addButton.addEventListener('click', () => appendRoom(['', '', '0'], true));
  form.addEventListener('input', update);
  form.addEventListener('submit', event => event.preventDefault());
  window.addEventListener('pageshow', update);
  appendRoom(['4,5', '3,8', '0'], false);
}
