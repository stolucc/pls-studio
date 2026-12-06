// Statistical inference, lesson 13: computational reproducibility, after Lakens (2022), Improving Your Statistical
// Inferences, chapter 14. Same data plus same code gives the same results: his Stroop report regenerated from the raw
// data as his R Markdown file computes it, the workflow (Git and GitHub, R Markdown, organising, archiving, Code
// Ocean), file naming, and the points his reproduction of Registered Reports turned up. The chapter's exercise is a
// hands-on workflow, so the questions here are our own.

import { useState } from 'react';
import { fmt } from '../format';
import { fileNameAdvice, reportP, stroopReport, type StroopChoices } from './reproducibility';
import { STROOP } from './stroop-data';
import { MultipleChoice, Scatter, Source } from './widgets';

const STEPS: [string, string][] = [
  [
    'A GitHub repository',
    'A versioned home for the project, with a licence (MIT for code, CC BY for materials) so others know what they may reuse; GitLab is an open-source alternative',
  ],
  ['Clone it in RStudio', 'A project folder on your computer, linked to the repository by Git'],
  [
    'An R Markdown file',
    'Text and code in one document, knitted to HTML or PDF; every number is computed when it is knitted',
  ],
  [
    'Load the data in code',
    'Download once (then comment the line out, with a note saying where the data came from), and read the local copy',
  ],
  [
    'Commit and push',
    'Each meaningful change becomes a version, with a message, that you can always return to',
  ],
  [
    'Organise data and code',
    'The TIER protocol, a codebook for every data file, and personal data kept safe (with consent to share it)',
  ],
  [
    'Archive',
    'GitHub is not an archive: link the repository to a stable repository such as the OSF, and register it when you publish',
  ],
  [
    'Share a runnable copy',
    'Code Ocean (or Docker) packages the code with its software, so others can rerun it in a browser',
  ],
];

export function Inference13() {
  const [choices, setChoices] = useState<StroopChoices>({ year: null, outlierSd: null });
  const [name, setName] = useState('1_my analysis.R');

  const report = stroopReport(STROOP, choices);
  const advice = fileNameAdvice(name);
  const kept = STROOP.congruent
    .map((c, i) => ({ c, i: STROOP.incongruent[i], y: STROOP.year[i] }))
    .filter((row) => choices.year === null || row.y === choices.year);

  return (
    <>
      <p>
        <strong>Computational reproducibility</strong> means that the same data give the same
        results: with the authors’ data and code you get exactly the numbers in their article.
        Studies that tried find it often fails: the code does not run, or not every analysis is in
        it. Lakens remembers “data rot” as a PhD student: months later, at the revision, he could
        not reproduce his own analyses, because he had not recorded how he dealt with outliers.
        There is no such thing as data rot, only a workflow that is not reproducible. The goal is
        that someone else, or you a year from now, can take the data, run the code and get the same
        results.
      </p>

      <h3>A report computed from the raw data</h3>
      <p>
        Lakens’s example is a Stroop task done online by 131 students, who reported how many seconds
        they took to name the colours of congruent and incongruent words. His R Markdown file reads
        the raw data and computes every number in its results paragraph when the document is
        knitted. Below, the paragraph is generated the same way, from his data. Change a choice and
        every number follows; nothing is copied by hand.
      </p>
      <div className="lesson-controls">
        {(
          [
            ['Both years', null],
            ['2013', 2013],
            ['2014', 2014],
          ] as const
        ).map(([label, year]) => (
          <button
            key={label}
            className={choices.year === year ? 'btn' : 'btn ghost'}
            onClick={() => setChoices((c) => ({ ...c, year }))}
          >
            {label}
          </button>
        ))}
        {(
          [
            ['No exclusions', null],
            ['Exclude beyond 3 SD', 3],
            ['Exclude beyond 2.5 SD', 2.5],
          ] as const
        ).map(([label, outlierSd]) => (
          <button
            key={label}
            className={choices.outlierSd === outlierSd ? 'btn' : 'btn ghost'}
            onClick={() => setChoices((c) => ({ ...c, outlierSd }))}
          >
            {label}
          </button>
        ))}
      </div>
      <blockquote className="lesson-report">
        The mean reaction time (in seconds) of participants in the Congruent condition (M ={' '}
        {fmt(report.congruent.m, 2)}, SD = {fmt(report.congruent.sd, 2)}) was lower than the mean of
        participants in the Incongruent condition (M = {fmt(report.incongruent.m, 2)}, SD ={' '}
        {fmt(report.incongruent.sd, 2)}, r = {fmt(report.r, 2)}). A dependent t-test indicated that
        based on our preregistered alpha level of 0.01 we could reject the null-hypothesis, t(
        {report.df}) = {fmt(report.t, 2)}, p {reportP(report.p)}. As we can expect from the Stroop
        effect, the standardized effect size is very large, Hedges’ g<sub>av</sub> ={' '}
        {fmt(report.gav, 2)}.
      </blockquote>
      <p>
        {report.n} participants
        {report.excluded > 0 ? `, ${report.excluded} excluded as outliers` : ''}. The full data give
        t(130) = 18.04 and g<sub>av</sub> = 1.76, as R gives from his file. Even the p-value’s
        format is code: three decimals, or “&lt; 0.001”. If the choice of year or exclusions lived
        only in your memory, this is how your own results would “rot”.
      </p>
      <div className="lesson-figure-row">
        <Scatter
          x={kept.map((row) => row.c)}
          y={kept.map((row) => row.i)}
          xLabel="Congruent (s)"
          yLabel="Incongruent (s)"
          title="Each student’s naming times (his first figure)"
        />
      </div>

      <h3>The workflow</h3>
      <div className="lesson-table-wrap">
        <table className="lesson-table lesson-compare">
          <thead>
            <tr>
              <th>Step</th>
              <th>What it gives you</th>
            </tr>
          </thead>
          <tbody>
            {STEPS.map(([step, what], i) => (
              <tr key={step}>
                <td>
                  {i + 1}. {step}
                </td>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Naming files</h3>
      <p>
        Keep names short but clear, without spaces (underscores, camelCase or dashes), and number
        sequential files with leading zeroes (01, 02) so they sort. Try a name:
      </p>
      <div className="lesson-controls">
        <input
          aria-label="File name"
          className="lesson-text"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <ul className="lesson-advice">
        {advice.length === 0 ? <li>A good name.</li> : advice.map((a) => <li key={a}>{a}</li>)}
      </ul>

      <h3>Points for improvement</h3>
      <p>
        When Lakens’s group tried to reproduce published Registered Reports, the same problems kept
        coming up:
      </p>
      <ul>
        <li>
          Add a codebook to every data file, in the language of the article, describing each
          variable and its values.
        </li>
        <li>
          Annotate the code: what each part does, which output it makes, and in which order scripts
          run (a README); you can even paste the results sentences into the code.
        </li>
        <li>Check that the shared code still reproduces everything after the revisions.</li>
        <li>
          List the packages at the top with their versions (sessionInfo(), packrat), and use
          relative paths (RStudio projects, the here package), never “c:/user/myfolder”.
        </li>
      </ul>
      <p>
        Learning these tools takes time and some frustration, but a basic workflow is within reach
        with little programming, saves time at the revision, and makes your work reusable.
      </p>

      <h3>Test yourself</h3>
      <p>
        The chapter’s exercise is to build this workflow yourself (Lakens’s versions: GitHub
        Lakens/reproducibility_assignment, OSF jky8s, a Code Ocean capsule). The questions below are
        our own.
      </p>
      <MultipleChoice
        n={1}
        question="What does computational reproducibility mean?"
        options={[
          'New data give the same conclusion',
          'The same data and code give the same results',
          'Another lab repeats the experiment',
          'The results are statistically significant',
        ]}
        correct={1}
        explanation="New data are replication, the topic of a later lesson."
      />
      <MultipleChoice
        n={2}
        question="Why compute the numbers in a results paragraph inside an R Markdown file?"
        options={[
          'It looks better',
          'Every number is recomputed from the raw data when the document is made, so none can be mistyped or out of date',
          'It makes p-values smaller',
        ]}
        correct={1}
        explanation="Change the data or a choice, and the text follows."
      />
      <MultipleChoice
        n={3}
        question="Why link a published article to the OSF instead of GitHub?"
        options={[
          'GitHub is a company service with no guarantee of long-term storage; the OSF is a stable repository',
          'GitHub does not allow data files',
          'The OSF runs the code',
        ]}
        correct={0}
        explanation="Articles last decades; choose a long-term data repository."
      />
      <MultipleChoice
        n={4}
        question="Which file name follows Lakens’s advice?"
        options={['Data Analysis Final.R', '1_start.R', '01_data_cleaning.R', 'dat_an_prjct.R']}
        correct={2}
        explanation="No spaces, a leading zero, and clear."
      />
      <MultipleChoice
        n={5}
        question="Your script reads c:/users/me/project/data.csv and loads packages without versions. What will go wrong for others?"
        options={[
          'Nothing',
          'The path does not exist on their computer, and newer package versions may change the results',
          'Only the figures will differ',
        ]}
        correct={1}
        explanation="Use relative paths and record package versions."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        14, “Computational reproducibility” (
        <a
          href="https://lakens.github.io/statistical_inferences/14-computationalreproducibility.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0. The Stroop data are from
        github.com/Lakens/Stroop (MIT licence, © 2018 Daniel Lakens); the report is computed as his
        main_analysis.Rmd computes it and checked against R; the questions are our own.
      </Source>
    </>
  );
}
