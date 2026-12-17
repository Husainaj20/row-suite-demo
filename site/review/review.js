const filter = document.querySelector('.filter');
const input = document.querySelector('#section-search');
const tiles = [...document.querySelectorAll('#section-list li')];
const count = document.querySelector('#section-count');

function showMatchingSections() {
  const terms = input.value.trim().toLowerCase().split(/\s+/);
  let visible = 0;
  for (const tile of tiles) {
    tile.hidden = !terms.every(term => tile.textContent.toLowerCase().includes(term));
    if (!tile.hidden) visible += 1;
  }
  count.textContent = visible === 0
    ? 'No matching sections'
    : visible === 1 ? '1 section' : `${visible} sections`;
}

filter.hidden = false;
input.addEventListener('input', showMatchingSections);
showMatchingSections();
