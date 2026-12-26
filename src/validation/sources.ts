// Links for the sources the verification ledger cites (verified.ts), matched on the start of a citation: a DOI
// (checked against Crossref, 2026-12-23) or, for sources without one (book chapters, software manuals, reference
// datasets), a web address. A citation's own doi/url takes precedence (cards.ts VerifiedBy).

export interface SourceLink {
  /** Matched against the citation's start (or, with `anywhere`, anywhere in it). */
  match: RegExp;
  doi?: string;
  url?: string;
}

const HANCOCK_MUELLER =
  'https://www.infoagepub.com/products/Structural-Equation-Modeling-2nd-Edition';

export const SOURCE_LINKS: SourceLink[] = [
  // ---- journal articles and software papers
  { match: /^Van Lissa et al\. \(2021\)/, doi: '10.1080/10705511.2020.1745644' },
  { match: /^Altinisik, Van Lissa, Hoijtink/, doi: '10.1037/met0000406' },
  { match: /^Agresti \(2010\)/, doi: '10.1002/9780470594001' },
  { match: /^Harman & Jones \(1966\)/, doi: '10.1007/BF02289468' },
  { match: /^Cohen \(1992\)/, doi: '10.1037/0033-2909.112.1.155' },
  { match: /^Preacher & Selig \(2012\)/, doi: '10.1080/19312458.2012.679848' },
  { match: /^Hwang & Takane \(2014\)/, doi: '10.1201/b17872' },
  { match: /^Viechtbauer & Cheung \(2010\)/, doi: '10.1002/jrsm.11' },
  { match: /^Shipley \(2009\)/, doi: '10.1890/08-1034.1' },
  { match: /^Kock \(2015\)/, doi: '10.4018/ijec.2015100101' },
  { match: /^Wolff & Preising \(2005\)/, doi: '10.3758/BF03206397' },
  { match: /^Brooks et al\. \(2017\)/, doi: '10.32614/RJ-2017-066' },
  { match: /^Sidik & Jonkman \(2007\)/, doi: '10.1002/sim.2688' },
  { match: /^Sidik & Jonkman \(2005\)/, doi: '10.1111/j.1467-9876.2005.00489.x' },
  { match: /^Zeileis, Kleiber & Jackman \(2008\)/, doi: '10.18637/jss.v027.i08' },
  { match: /^Rizopoulos \(2006\)/, doi: '10.18637/jss.v017.i05' },
  { match: /^DerSimonian & Kacker \(2007\)/, doi: '10.1016/j.cct.2006.04.004' },
  { match: /^Gui, Meierer, Schilter & Algesheimer \(2023\)/, doi: '10.18637/jss.v107.i03' },
  { match: /^Anscombe \(1973\)/, doi: '10.1080/00031305.1973.10478966' },
  { match: /^Bauer & Curran \(2003\)/, doi: '10.1037/1082-989X.8.3.338' },
  { match: /^Duval & Tweedie \(2000\)/, doi: '10.1111/j.0006-341X.2000.00455.x' },
  { match: /^Shrout & Fleiss \(1979\)/, doi: '10.1037/0033-2909.86.2.420' },
  { match: /^McNeish, Stapleton & Silverman \(2017\)/, doi: '10.1037/met0000078' },
  { match: /^Kim \(2015\)/, doi: '10.5351/CSAM.2015.22.6.665' },
  { match: /^Lindell & Whitney \(2001\)/, doi: '10.1037/0021-9010.86.1.114' },
  { match: /^Williams & Anderson \(1994\)/, doi: '10.1037/0021-9010.79.3.323' },
  { match: /^Williams, Hartman & Cavazotte \(2010\)/, doi: '10.1177/1094428110366036' },
  { match: /^Richardson, Simmering & Sturman \(2009\)/, doi: '10.1177/1094428109332834' },
  { match: /^Kenny, Kaniskan & McCoach \(2015\)/, doi: '10.1177/0049124114543236' },
  { match: /^Siemsen, Roth & Oliveira \(2010\)/, doi: '10.1177/1094428109351241' },
  { match: /^Viechtbauer \(2005\)/, doi: '10.3102/10769986030003261' },
  { match: /^Viechtbauer \(2007\)/, doi: '10.1002/sim.2514' },
  { match: /^Konstantopoulos \(2011\)/, doi: '10.1002/jrsm.35' },
  { match: /^Hanley & McNeil \(1982\)/, doi: '10.1148/radiology.143.1.7063747' },
  { match: /^Bollen & Stine \(1992\)/, doi: '10.1177/0049124192021002004' },
  { match: /^Franke & Sarstedt \(2019\)/, doi: '10.1108/IntR-12-2017-0515' },
  { match: /^Sarstedt, Hair, Cheah, Becker & Ringle \(2019\)/, doi: '10.1016/j.ausmj.2019.05.003' },
  { match: /^Monecke & Leisch \(2012\)/, doi: '10.18637/jss.v048.i03' },
  { match: /^Bland & Altman \(1986\)/, doi: '10.1016/S0140-6736(86)90837-8' },
  {
    match: /^Evans, Leckie, Subramanian, Bell & Merlo \(2024\)/,
    doi: '10.1016/j.ssmph.2024.101664',
  },
  { match: /^Eid \(2000\)/, doi: '10.1007/BF02294377' },
  { match: /^Polit & Beck \(2006\)/, doi: '10.1002/nur.20147' },
  { match: /^Kolbe(, Molenaar, Jak & Jorgensen| et al\.) \(2024\)/, doi: '10.1037/met0000501' },
  {
    match: /^Normand \(1999\)/,
    doi: '10.1002/(SICI)1097-0258(19990215)18:3<321::AID-SIM28>3.0.CO;2-P',
  },
  { match: /^Berkey et al\. \(1995\)/, doi: '10.1002/sim.4780140406' },
  { match: /^Knapp & Hartung \(2003\)/, doi: '10.1002/sim.1482' },
  { match: /^McClish \(1989\)/, doi: '10.1177/0272989X8900900307' },
  { match: /^Lefcheck \(2016\)/, doi: '10.1111/2041-210X.12512' },
  {
    match: /^McNeish & Wolf \(2023\), Behavior Research Methods/,
    doi: '10.3758/s13428-022-01847-y',
  },
  { match: /^McNeish & Wolf \(2023\)/, doi: '10.1037/met0000425' },
  { match: /^McNeish & Manapat \(2024\)/, doi: '10.1080/10705511.2023.2225132' },
  { match: /^McNeish & Wolf \(2024\)/, doi: '10.1080/10705511.2024.2308005' },
  { match: /^Efron & Tibshirani \(1993\)/, doi: '10.1201/9780429246593' },
  {
    match: /^Hair, Hult, Ringle & Sarstedt \(2022\)/,
    url: 'https://search.worldcat.org/isbn/9781544396408',
  },
  { match: /^Kock & Hadaya \(2018\)/, doi: '10.1111/isj.12131' },
  { match: /^Flora & Curran \(2004\)/, doi: '10.1037/1082-989X.9.4.466' },
  { match: /^Oberski \(2014\)/, doi: '10.18637/jss.v057.i01' },
  { match: /^Games & Howell \(1976\)/, doi: '10.3102/10769986001002113' },
  { match: /^Rouder, Speckman, Sun, Morey & Iverson \(2009\)/, doi: '10.3758/PBR.16.2.225' },
  { match: /^Rouder & Morey \(2012\)/, doi: '10.1080/00273171.2012.734737' },
  { match: /^Wetzels & Wagenmakers \(2012\)/, doi: '10.3758/s13423-012-0295-x' },
  { match: /^Rosseel & Loh \(2024\)/, doi: '10.1037/met0000503' },
  { match: /^Mulder & Hamaker \(2021\)/, doi: '10.1080/10705511.2020.1784738' },
  { match: /^Stijnen, Hamza & Özdemir \(2010\)/, doi: '10.1002/sim.4040' },
  {
    match: /^Zhou, Brizendine & Pritz \(1999\)/,
    doi: '10.1002/(SICI)1097-0258(19990315)18:5<557::AID-SIM53>3.0.CO;2-F',
  },
  { match: /^Svetina, Rutkowski & Rutkowski \(2020\)/, doi: '10.1080/10705511.2019.1602776' },
  {
    match: /^Pfadt, van den Bergh, Sijtsma, Moshagen & Wagenmakers \(2022\)/,
    doi: '10.1080/00273171.2021.1891855',
  },
  { match: /^Fleishman \(1978\)/, doi: '10.1007/BF02293811' },
  { match: /^Marcoulides & Yuan \(2017\)/, doi: '10.1080/10705511.2016.1225260' },
  { match: /^Hosmer, Lemeshow & Sturdivant \(2013\)/, doi: '10.1002/9781118548387' },
  { match: /^Vale & Maurelli \(1983\)/, doi: '10.1007/BF02293687' },
  { match: /^Asparouhov & Muthén \(2014\)/, doi: '10.1080/10705511.2014.919210' },
  { match: /^Callaway & Sant’Anna \(2021\)/, doi: '10.1016/j.jeconom.2020.12.001' },
  { match: /^Card & Krueger \(1994\)/, url: 'https://www.jstor.org/stable/2118030' },
  { match: /^Lenth \(2016\)/, doi: '10.18637/jss.v069.i01' },
  {
    match: /^Wagenmakers, Love, Marsman, Jamil, Ly et al. \(2018\)/,
    doi: '10.3758/s13423-017-1323-7',
  },
  { match: /^Gûnel & Dickey \(1974\)/, doi: '10.1093/biomet/61.3.545' },
  { match: /^Gwet \(2008\)/, doi: '10.1348/000711006X126600' },
  { match: /^Azen & Budescu \(2003\)/, doi: '10.1037/1082-989X.8.2.129' },
  { match: /^Hoijtink, Mulder, van Lissa & Gu \(2019\)/, doi: '10.1037/met0000201' },
  { match: /^Lee & Wagenmakers \(2013\)/, doi: '10.1017/CBO9781139087759' },
  // Books without a DOI: the edition used, by its ISBN (read from the book itself), in WorldCat's catalogue
  { match: /^Tabachnick & Fidell \(2013\)/, url: 'https://search.worldcat.org/isbn/9780205890811' },
  { match: /^Kenny, Kashy & Cook \(2006\)/, url: 'https://search.worldcat.org/isbn/9781572309869' },
  { match: /^Brown \(2015\)/, url: 'https://search.worldcat.org/isbn/9781462515363' },
  { match: /^Henseler \(2021\)/, url: 'https://search.worldcat.org/isbn/9781462545605' },
  {
    match: /^Raudenbush \(2009\)/,
    url: 'https://www.russellsage.org/publications/handbook-research-synthesis-and-meta-analysis-second-edition',
  },
  { match: /^Heiss \(2020\)/, url: 'http://www.urfie.net/' },
  {
    match: /^G\*Power 3\.1 manual/,
    url: 'https://www.psychologie.hhu.de/arbeitsgruppen/allgemeine-psychologie-und-arbeitspsychologie/gpower',
  },
  // ---- books
  { match: /^Bollen \(1989\)/, doi: '10.1002/9781118619179' },
  { match: /^Byrne \(2012\)/, doi: '10.4324/9780203807644' },
  { match: /^Borenstein, Hedges, Higgins & Rothstein \(2021\)/, doi: '10.1002/9781119558378' },
  { match: /^Borenstein et al\. \(2009\)/, doi: '10.1002/9780470743386' },
  { match: /^Cheung \(2015\)/, doi: '10.1002/9781118957813' },
  { match: /^Hollander, Wolfe & Chicken \(2014\)/, doi: '10.1002/9781119196037' },
  { match: /^Raykov & Marcoulides \(2006\)/, doi: '10.4324/9780203930687' },
  { match: /^Wilcox \(2012\)/, doi: '10.1016/C2010-0-67044-1' },
  { match: /^Keith \(2019\)/, doi: '10.4324/9781315162348' },
  {
    match: /^Hair(, Hult, Ringle, Sarstedt, Danks & Ray| et al\.) \(2021\)/,
    doi: '10.1007/978-3-030-80519-7',
  },
  // ---- chapters of Hancock & Mueller (eds., 2013), Structural Equation Modeling: A Second Course (no DOI)
  {
    match:
      /^(Rigdon|Stapleton|Hancock, Harring & Lawrence|Hancock & French|Hershberger & Marcoulides|Finney & DiStefano|Thompson & Green|Marsh, Wen, Hau & Nagengast) \(2013\)/,
    url: HANCOCK_MUELLER,
  },
  // ---- manuals, reference datasets, encyclopaedias
  { match: /^Krippendorff \(2011\)/, url: 'https://repository.upenn.edu/asc_papers/43' },
  { match: /^NIST\/SEMATECH e-Handbook/, url: 'https://www.itl.nist.gov/div898/handbook/' },
  {
    match: /^NIST (StRD|Statistical Reference Datasets)/,
    url: 'https://www.itl.nist.gov/div898/strd/',
  },
  { match: /^Wikipedia, “Cohen’s kappa”/, url: 'https://en.wikipedia.org/wiki/Cohen%27s_kappa' },
  { match: /^Wikipedia, “Fleiss’ kappa”/, url: 'https://en.wikipedia.org/wiki/Fleiss%27_kappa' },
];

/** The Mplus User's Guide page of the first example a citation names ("example 5.5part2" → ex5.5). */
function mplusPage(citation: string): string | null {
  const m = /^Mplus User’s Guide.*?examples? (\d+)\.(\d+)/.exec(citation);
  return m ? `https://www.statmodel.com/usersguide/chap${m[1]}/ex${m[1]}.${m[2]}.html` : null;
}

/** A citation's link from the table (or the Mplus User's Guide), if any. */
export function linkOfCitation(citation: string): { doi?: string; url?: string } | null {
  for (const s of SOURCE_LINKS)
    if (s.match.test(citation)) return s.doi ? { doi: s.doi } : { url: s.url };
  const mplus = mplusPage(citation);
  return mplus ? { url: mplus } : null;
}

/**
 * The original studies and books the R-package and textbook examples name in their source line ("lavaan, ?sem
 * (Bollen 1989)"), matched anywhere in it: DOIs checked against Crossref (2026-12-23). The home screen adds the link
 * beside the example's documentation links.
 */
export const STUDY_DOIS: { match: RegExp; label: string; doi: string }[] = [
  { match: /Bollen,? \(?1989/, label: 'Bollen (1989)', doi: '10.1002/9781118619179' },
  {
    match: /Azzalini & Bowman,? \(?1990/,
    label: 'Azzalini & Bowman (1990)',
    doi: '10.2307/2347385',
  },
  {
    match: /McCullagh & Nelder,? \(?1989/,
    label: 'McCullagh & Nelder (1989)',
    doi: '10.1007/978-1-4899-3242-6',
  },
  { match: /Hraba & Grant,? \(?1970/, label: 'Hraba & Grant (1970)', doi: '10.1037/h0030043' },
  {
    match: /Sterba & MacCallum,? \(?2010/,
    label: 'Sterba & MacCallum (2010)',
    doi: '10.1080/00273171003680302',
  },
  {
    match: /Bock & Lieberman,? \(?1970/,
    label: 'Bock & Lieberman (1970)',
    doi: '10.1007/BF02291262',
  },
  {
    match: /Belenky et al\.,? \(?2003/,
    label: 'Belenky et al. (2003)',
    doi: '10.1046/j.1365-2869.2003.00337.x',
  },
  { match: /Cohen,? \(?1988/, label: 'Cohen (1988)', doi: '10.4324/9780203771587' },
  {
    match: /Little et al\.,? \(?2002/,
    label: 'Little et al. (2002)',
    doi: '10.1207/S15328007SEM0902_1',
  },
  { match: /Agresti,? \(?2002/, label: 'Agresti (2002)', doi: '10.1002/0471249688' },
  { match: /Agresti,? \(?2007/, label: 'Agresti (2007)', doi: '10.1002/0470114754' },
  { match: /Box & Tiao,? \(?1973/, label: 'Box & Tiao (1973)', doi: '10.1002/9781118033197' },
  {
    match: /Cebotari & Vink,? \(?2013/,
    label: 'Cebotari & Vink (2013)',
    doi: '10.1177/0020715213508567',
  },
];

/** The DOI links of the studies a source line names, in table order (without a DOI: none). */
export function studyLinks(source: string): { label: string; url: string }[] {
  return STUDY_DOIS.filter((s) => s.doi && s.match.test(source)).map((s) => ({
    label: `${s.label}, doi:${s.doi}`,
    url: `https://doi.org/${s.doi}`,
  }));
}
