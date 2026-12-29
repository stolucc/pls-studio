// The analyses that live as cards on the Analyses tab.

import { matchAnalysis } from './match';
import { didAnalysis } from './did';
import { regressionAnalysis } from './regression';
import { ncaAnalysis } from './nca';
import { ncaDifferenceAnalysis } from './ncaDifference';
import { ncaPowerAnalysis } from './ncaPower';
import { qcaAnalysis } from './qca';
import { rsaAnalysis } from './rsa';
import { endoAnalysis } from './endo';
import { lmmAnalysis } from './lmm';
import { glmmAnalysis } from './glmm';
import { efaAnalysis } from './efa';
import { influenceAnalysis, screenAnalysis } from './screen';
import { exploreAnalysis } from './explore';
import { missingDataAnalysis } from './missingData';
import { chartAnalysis } from './charts';
import { irtAnalysis, lcaAnalysis } from './items';
import { mixtureAnalysis } from './mixture';
import { dsemAnalysis } from './dsem';
import { quadAnalysis } from './quadml';
import { gmmAnalysis, growthAnalysis, riclpmAnalysis } from './longitudinal';
import {
  blindfoldAnalysis,
  ccaAnalysis,
  compareAnalysis,
  ctaAnalysis,
  groupsAnalysis,
  predictAnalysis,
} from './plsAssessment';
import { fimixAnalysis, pathmoxAnalysis, posAnalysis, rebusAnalysis } from './segmentation';
import { mcPlanAnalysis } from './samplePlan';
import {
  bollenStineAnalysis,
  compareParamsAnalysis,
  ivAnalysis,
  samAnalysis,
  compositesAnalysis,
  scoreWeightsAnalysis,
} from './cbModel';
import { specSearchAnalysis } from './specSearch';
import { equivalentAnalysis } from './equivalent';
import { lmWaldAnalysis } from './lmWald';
import { hypothesesAnalysis } from './hypotheses';
import { hypMeansAnalysis } from './hypmeans';
import { apimAnalysis } from './apim';
import { regsemAnalysis } from './regularized';
import { methodCompareAnalysis } from './methodCompare';
import { nonlinearAnalysis } from './nonlinear';
import {
  compareModelsAnalysis,
  discriminantAnalysis,
  epcAnalysis,
  localFitAnalysis,
} from './cbDiag';
import { parcelAllocationAnalysis } from './parcels';
import { dfiAnalysis } from './dfi';
import { semsensAnalysis } from './semsens';
import { medsensAnalysis } from './medsens';
import { sampleSizeAnalysis } from './sampleSize';
import { egaAnalysis, networkAnalysis } from './network';
import { runAnalysis } from './runCard';
import { BASIC_TEST_TYPES } from './tests';
import { BAYES_TYPES } from './bayes';
import { VALIDITY_TYPES } from './validity';
import { bsemAnalysis } from './bsem';
import { snapshotAnalysis } from './snapshot';
import { bmvregAnalysis, customMlAnalysis } from './customml';
import { twoLevelEfaAnalysis } from './twolevelefa';
import { mumlAnalysis } from './muml';
import { REPORTING_ANALYSES } from './reporting';
import {
  alignmentAnalysis,
  dmacsAnalysis,
  longInvarianceAnalysis,
  lsemAnalysis,
  mimicDifAnalysis,
  mnlfaAnalysis,
} from './invariance';
import { guidedInvarianceAnalysis } from './guidedInvariance';
import { mnlfacAnalysis } from './mnlfaContinuous';
import { twinAnalysis } from './twin';
import type { AnalysisType } from './types';
import { withSplit } from './split';
import { rmseaSmallDfAnalysis } from './rmseaSmallDf';
import { classEnumAnalysis } from './classEnum';

export const ANALYSIS_TYPES: AnalysisType[] = [
  runAnalysis,
  snapshotAnalysis,
  methodCompareAnalysis,
  parcelAllocationAnalysis,
  screenAnalysis,
  exploreAnalysis,
  missingDataAnalysis,
  withSplit(chartAnalysis),
  influenceAnalysis,
  // (split by group: one result section per group; see split.tsx)
  ...(BASIC_TEST_TYPES as AnalysisType[]).map((t) => withSplit(t)),
  pcorAnalysis,
  stdPowerAnalysis,
  ...BAYES_TYPES,
  regressionAnalysis,
  dominanceAnalysis,
  maihdaAnalysis,
  twinAnalysis,
  kmAnalysis,
  discrimAnalysis,
  cancorrAnalysis,
  loglinearAnalysis,
  arimaAnalysis,
  customMlAnalysis,
  bmvregAnalysis,
  didAnalysis,
  medsensAnalysis,
  efaAnalysis,
  twoLevelEfaAnalysis,
  mumlAnalysis,
  ...VALIDITY_TYPES,
  scoreTestAnalysis,
  guidedInvarianceAnalysis,
  alignmentAnalysis,
  dmacsAnalysis,
  mnlfaAnalysis,
  mnlfacAnalysis,
  lsemAnalysis,
  mimicDifAnalysis,
  irtAnalysis,
  lcaAnalysis,
  mixtureAnalysis,
  quadAnalysis,
  networkAnalysis,
  egaAnalysis,
  bollenStineAnalysis,
  compareParamsAnalysis,
  samAnalysis,
  compositesAnalysis,
  ivAnalysis,
  scoreWeightsAnalysis,
  localFitAnalysis,
  dsepAnalysis,
  discriminantAnalysis,
  compareModelsAnalysis,
  epcAnalysis,
  specSearchAnalysis,
  equivalentAnalysis,
  lmWaldAnalysis,
  hypothesesAnalysis,
  hypMeansAnalysis,
  apimAnalysis,
  regsemAnalysis,
  dfiAnalysis,
  rmseaSmallDfAnalysis,
  classEnumAnalysis,
  semsensAnalysis,
  powerAnalysis,
  metaAnalysis,
  rocAnalysis,
  metaSemAnalysis,
  semTreeAnalysis,
  bsemAnalysis,
  predictAnalysis,
  blindfoldAnalysis,
  compareAnalysis,
  groupsAnalysis,
  plsMultilevelAnalysis,
  ctaAnalysis,
  ccaAnalysis,
  nonlinearAnalysis,
  sampleSizeAnalysis,
  rebusAnalysis,
  pathmoxAnalysis,
  fimixAnalysis,
  posAnalysis,
  mcPlanAnalysis,
  rsaAnalysis,
  psemAnalysis,
  matchAnalysis,
  ncaAnalysis,
  ncaDifferenceAnalysis,
  ncaPowerAnalysis,
  qcaAnalysis,
  endoAnalysis,
  lmmAnalysis,
  glmmAnalysis,
  growthAnalysis,
  longInvarianceAnalysis,
  riclpmAnalysis,
  dpmAnalysis,
  tvemAnalysis,
  lcsAnalysis,
  gmmAnalysis,
  dsemAnalysis,
  ...REPORTING_ANALYSES,
];
import { powerAnalysis } from './power';
import { stdPowerAnalysis } from './stdPower';
import { pcorAnalysis } from './pcor';
import { dominanceAnalysis } from './dominance';
import { maihdaAnalysis } from './maihda';
import { dsepAnalysis } from './dsep';
import { tvemAnalysis } from './tvem';
import { dpmAnalysis } from './dpm';
import { kmAnalysis } from './km';
import { discrimAnalysis } from './discrim';
import { cancorrAnalysis } from './cancorr';
import { loglinearAnalysis } from './loglinear';
import { arimaAnalysis } from './arima';
import { metaSemAnalysis } from './metasem';
import { semTreeAnalysis } from './semtree';
import { plsMultilevelAnalysis } from './plsMultilevel';
import { scoreTestAnalysis } from './scoretest';
import { lcsAnalysis } from './lcs';
import { psemAnalysis } from './psem';
import { metaAnalysis } from './meta';
import { rocAnalysis } from './roc';

export const analysisType = (id: string): AnalysisType | undefined =>
  ANALYSIS_TYPES.find((t) => t.id === id);
