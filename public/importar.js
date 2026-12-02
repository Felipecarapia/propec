// Recebe no #hash o que o coletor do Google Maps extraiu e grava na base local.
// Aceita um lote ({ nicho, regiao, leads }) ou vários ({ lotes: [...] }).
const status = document.getElementById('status');
try {
  const dados = JSON.parse(decodeURIComponent(location.hash.slice(1)));
  history.replaceState(null, '', location.pathname);
  const lotes = Array.isArray(dados.lotes) ? dados.lotes : [dados];
  const feitos = [];
  for (const lote of lotes) {
    const res = await fetch('/api/import', { method: 'POST', body: JSON.stringify(lote) });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || res.status);
    feitos.push(`${lote.nicho}: ${out.total}`);
  }
  status.textContent = `ok ${feitos.join(', ')}`;
} catch (e) {
  status.textContent = `erro: ${e.message}`;
}
document.title = status.textContent;
