/* Pontos de integração da seleção oficial nas telas e filtros locais. */
(() => {
  const AQ = window.AQ;
  if (!AQ?.prefillCidades) return;
  const uf = document.getElementById("reportUf"),
    municipio = document.getElementById("city");
  if (uf && municipio) {
    AQ.preencherUF(uf, {
      selected: uf.value,
      defaultUF: "MT",
    });
    AQ.prefillCidades(uf, municipio);
  }
  const territoryUF = document.getElementById("gestaoUF"),
    territoryCity = document.getElementById("gestaoCity");
  if (territoryUF && territoryCity) {
    AQ.prefillCidades(territoryUF, territoryCity, {
      filter: true,
    });
    const toolbar = territoryCity.closest(".territory-toolbar"),
      hint = document.getElementById(territoryCity.id + "-hint");
    if (toolbar && hint)
      toolbar.insertBefore(hint, document.getElementById("gestaoTerritoryCount"));
  }
})();
