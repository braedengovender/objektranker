// Every member of each group, spelled the way COSMO spells them.
export const GROUPS = {
  idntt: "DoHun HeeJu SunJae TaeIn JaeYoung JuHo JiWoon HwanHee CheongMyeong Towa KyuHyuk NuRi SeongJun YeJoon GyeongBeen EunSoo GiWoong JooHeon GyungHo EunChan EunSung DoHyung GyeongRyul JiHoo".split(" "),
  tripleS: "SeoYeon HyeRin JiWoo ChaeYeon YooYeon SooMin NaKyoung YuBin Kaede DaHyun Kotone YeonJi Nien SoHyun Xinyu Mayu Lynn JooBin HaYeon ShiOn ChaeWon Sullin SeoAh JiYeon".split(" "),
  artms: "HeeJin HaSeul KimLip JinSoul Choerry".split(" "),
};
// COSMO's "Artist" trait, lowercased, to the group key used on this site
export const ARTIST_KEYS = { idntt: "idntt", triples: "tripleS", artms: "artms" };
export const groupOf = (name) => {
  const k = String(name || "").toLowerCase();
  return Object.keys(GROUPS).find((g) => g.toLowerCase() === k) || null;
};
export const memberIn = (group, name) =>
  (GROUPS[group] || []).find((m) => m.toLowerCase() === String(name || "").toLowerCase()) || null;
