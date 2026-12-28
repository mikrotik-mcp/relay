// Pinned to the same runtime and Web demo language codes as scripts/tinyasr.ts.
export const tinyBase =
  "https://raw.githubusercontent.com/dkaraush/tinyasr/39021c5372df3d311c9968583c60331e03ab097b/";
export type TinyPack = {
  id: string;
  codes: string[];
  bytes: number;
  sha256: string;
};
const pack = (
  id: string,
  codes: string,
  bytes: number,
  sha256: string,
): TinyPack => ({ id, codes: codes.split(" "), bytes, sha256 });
// prettier-ignore
export const tinyPacks = [
  pack("fa", "fa", 35815700, "aaec798b1752cac92070a21f76ade1eb5773d118990345006f92891978a81514"),
  pack("en-fa", "en fa", 30111631, "026ec5da9f9eede7619f2c18e1fe2766a389dd6368f998572d2edc7cb9e36411"),
  pack("bn", "bn", 35834382, "acf676cdf33b97072f83224a5af7af105f1a4d86d7e448b6a4afc5d387cba791"),
  pack("am", "am", 36730123, "51a75b6df8bdc1b1d220015c5a9849499dfe63b8e1c59b7e9d4fa5777f6bb827"),
  pack("ar", "ar ar-EG ar-Levantine ar-Gulf ar-IQ ar-MA ar-DZ ar-TN ar-LY ar-SD ar-YE ar-MR", 31288207, "5fe1ead077de58c3ad899b9ca8f25bf64797872ca8f8a380d41a8ed927e8cbb4"),
  pack("be", "be", 36771925, "550c75a2e67f7d9a8f9a294a30d174ea3d4e6823035ce7905581f034c406f744"),
  pack("bg-sr-hr-bs-sl-mk", "bg sr sr_latn hr bs sl mk", 36792926, "633afa5ce0d5f8395bf340c40d74135e8c688e9039d7a29b2f3793ceb1fe55a9"),
  pack("el", "el", 35845004, "d3f8672c1908d2bcc34c92ee33b32ea89deea0c0e94559b923d5b4a7f3cc2361"),
  pack("en-es-it-pt", "es it pt", 32201841, "7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20"),
  pack("en-km", "km", 30127841, "3c967ecf85208ef859f8610084df306b844f01a82f072aeda1413f960774d590"),
  pack("en-ru-uk", "en ru uk", 33400935, "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53"),
  pack("fr-de", "fr de", 32274593, "bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226"),
  pack("gu-bn-pa-si-or-as", "gu bn pa si or as", 38290793, "5199fb8981ed019731d7baa1b078043607814b9c10ee76f0ef741a4583d9c83d"),
  pack("he", "he", 37799563, "dcda824d137c690816796803af6dfccaab82beb3a1d9387e446803b12aa2d365"),
  pack("hi-mr-ur", "hi hi-Deva mr mr-Deva ur", 31845599, "5f537351717b1770462a9d5b5c073e02a8f861b7610afcf517f7b7127cff3840"),
  pack("hu-fi-et", "hu fi et", 37774766, "1a9748a89206e1dd0d34111d36e9c26e6ce81118da9258287601adcaaebca353"),
  pack("id-ms", "id ms", 31307751, "6182c427226c7ac59e92690fb86cde8414eba8ecb41af1d048bfb19d0e552756"),
  pack("ja", "ja ja-Hira ja-Kana", 38764152, "a45ae9ceefd835f445129186d305162ee40a2c7603b2c8bd762e4a51cbb303d7"),
  pack("ka-hy", "ka hy", 36813389, "28977ea8f4dae34968e1bc8f717dc8c34773fdbad97e5991c4fa369e22e5d73b"),
  pack("kk-ky", "kk ky", 37766871, "8cebf29c2f128fbbeed46a93681f47303dc80d0418a723671ba56fe2c2da1f06"),
  pack("ko", "ko", 37771646, "90628502ceb88b0d06f7d47a0d01f2a2c5be7ff5df940050c8a58837396a24f0"),
  pack("ku", "ku-Kurmanji ku-Sorani", 36787172, "9036cad19914bbdef6e57e75632c397bfea8a38fa2c247ac07098deb73e4b04a"),
  pack("lt-lv", "lt lv", 36807639, "908d833e27a77289c20ff114b9567e45836d33eb7b79af037df649906b7d6991"),
  pack("mn", "mn", 36715471, "4ad0c074a4996f2e7de27a96504b5967fb53dc218b1c701c7c7b34d87f50f295"),
  pack("my", "my", 35838550, "d0deec7b8c745e5f66424c3b98e745d300b0c5f881372a040216dfcbdffda7ce"),
  pack("nl-sv-no-da-is-af", "nl sv no-Bokmål no-Nynorsk da is af", 38278216, "f3953e13b986071c11fc333ae6d9ca973fc0a67e9364fb5203e4ac7082e8d234"),
  pack("pl-cs-sk", "pl cs sk", 31813790, "571550b959e5214de3d8426db75cf108eda63bb532795200c32f0838fbb91849"),
  pack("ro-sq", "ro sq", 36809390, "3ded1e7a2330cf38ebabbf1521d90f91ab6f3c32fbf01be009910fc190546d91"),
  pack("ta-te-kn-ml", "ta te kn ml", 38749394, "650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853"),
  pack("tg", "tg", 36742404, "33eaf337b15c98673606e8865be06aa5847c329aed16fd623ac80cdf46592785"),
  pack("th-lo", "th lo", 36804890, "eb8454822468b5d6b84846cd51ad92b1714278d435cefb818f8b43de68916e5c"),
  pack("tk", "tk", 36778359, "17c8a03f92f6a80f3d20536fea81b685b8fe801f7b2226c767cf0f27fb27c967"),
  pack("tr-az", "tr az", 31313514, "84120b4649fa4d0d44888ef149d03cac9e4cdfd895d3dd17739f07cc63c85f67"),
  pack("tt-ba", "tt ba", 37754690, "ef115fb5378a2dfed47504c39383fb64a57561fdc417044e1732a2959b7feb7c"),
  pack("uz", "uz-Latn uz-Latin-Russian uz-Cyrl", 34192850, "525696fb30a35ca5adb5615faec55553f451b9c2aa5401b33fa15bec2ae833b6"),
  pack("vi", "vi", 36794081, "3181dd5e2382c447fb09e204b90dd43f5cf93d44dab32ee20bb2b162cee139bb"),
  pack("yue", "yue", 39728127, "8e7cce5aed5c546930259bb7f0eb5073b72194c2a403775b5b30e00c32fec29e"),
  pack("zh", "zh-Hans zh-Hant", 37248441, "5c381dab6ed388ac485c957835e3fe0d67edaebf00c98163b0666dabab478eea"),
];
export const bundled = (p: TinyPack) => p.id === "fa" || p.id === "en-fa";
