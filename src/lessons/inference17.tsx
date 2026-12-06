// Statistical inference, lesson 17: FAIR data and code sharing, after Lakens (2022), Improving Your Statistical
// Inferences, chapter 18. Choosing a repository now that the OSF is closing (longevity, API, metadata, anonymous
// review, usability, the GDPR), and making data and code machine readable, with checks for file and column names.
// The chapter has no test-yourself section, so the questions here are our own.

import { useState } from 'react';
import { columnNameProblems, fileNameProblems, recommend, REPOSITORIES } from './fair';
import { MultipleChoice, Source } from './widgets';

const API_TEXT = {
  good: 'Good',
  usable: 'Usable',
  undocumented: 'Undocumented',
  none: 'None',
};

export function Inference17() {
  const [workflow, setWorkflow] = useState({
    programmatic: true,
    pseudonymised: false,
    code: true,
  });
  const [files, setFiles] = useState(
    'study-01_data.csv\nStudy 2 results.xlsx\nstudy-02_codebook.csv',
  );
  const [header, setHeader] = useState('participant_id,SE1,Self Esteem 2,panas_1');

  const fileList = files.split('\n').filter((f) => f.trim() !== '');
  const columns = header.split(',');

  return (
    <>
      <p>
        The Center for Open Science has announced that from November 16, 2026, no new projects can
        be created on the OSF; projects then become read-only, and private ones are expected to be
        deleted. The OSF taught a generation of scientists to share data, code and materials; they
        now need another repository. That organisations store data for free, for decades, is a
        remarkable service.
      </p>

      <h3>Choosing a repository</h3>
      <div className="lesson-table-wrap">
        <table className="lesson-table lesson-compare">
          <thead>
            <tr>
              <th>Repository</th>
              <th>Host</th>
              <th>API</th>
              <th>Anonymous review</th>
              <th>Pseudonymised data (GDPR)</th>
            </tr>
          </thead>
          <tbody>
            {REPOSITORIES.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td>{r.host}</td>
                <td>{API_TEXT[r.api]}</td>
                <td>{r.anonymousReview}</td>
                <td>{r.pseudonymised ? 'Yes' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        The rows are in Lakens’s order of likely longevity; all should last at least a decade, and
        ResearchBox backs up to Zenodo. <strong>API</strong>: machines reuse data as much as people
        do, and future search tools will crawl repositories through their APIs. ResearchBox has
        none, which keeps Lakens from recommending it as the main OSF alternative; PsychArchives’s
        is undocumented and cannot fetch restricted files; Dataverse is software run by many
        institutions, each on its own domain. <strong>Metadata</strong> lets people find data that
        no paper links to: Zenodo’s is structured for citation (upload types, related identifiers
        such as isSupplementTo, grants), Dataverse and PsychArchives follow standards such as Dublin
        Core, and ResearchBox generates codebooks from the files, an idea others could learn from. A
        metadata JSON file beside the data, like a README, works anywhere.
      </p>
      <p>
        <strong>Usability</strong>: ResearchBox and PsychArchives are the smoothest to use by hand;
        Zenodo has no folders; GitHub is used through software (RStudio’s Git pane, GitHub Desktop,
        the command line). ResearchBox searches inside data and code files, and Dataverse searches
        inside tabular data through its API (find every dataset with PANAS data).{' '}
        <strong>The GDPR</strong> does not cover fully anonymised data, but most research data is
        pseudonymised: an ID could be linked to an email address held elsewhere. CERN is an
        international organisation outside the GDPR, so Zenodo cannot sign data processing
        agreements and cannot lawfully hold pseudonymised data, however good its practices.
      </p>
      <fieldset className="lesson-controls">
        <legend>Your situation</legend>
        {(
          [
            ['programmatic', 'I work in R or Python'],
            ['code', 'Code goes with the data'],
            ['pseudonymised', 'The data are pseudonymised'],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={workflow[key]}
              onChange={(e) => setWorkflow((w) => ({ ...w, [key]: e.target.checked }))}
            />{' '}
            {label}
          </label>
        ))}
      </fieldset>
      <p className="lesson-report">
        Lakens’s summary suggests: <strong>{recommend(workflow).join(', or ')}</strong>.
      </p>

      <h3>Machine-readable data and code</h3>
      <p>
        The European Code of Conduct for Research Integrity asks for data “as open as possible, as
        closed as necessary” and FAIR: <strong>F</strong>indable, <strong>A</strong>ccessible,{' '}
        <strong>I</strong>nteroperable, <strong>R</strong>eusable. The real audience of a repository
        is often a script. Keep files under 100 MB and a repository under 500 MB (compress large
        .csv files, zip bulky material, leave out what code regenerates), and cite a repository in
        the reference list rather than linking to a GitHub page that mixes it with unrelated
        software.
      </p>
      <p>
        Organise folders by study, with <code>data</code>, <code>code</code>, <code>output</code>,{' '}
        <code>materials</code> and <code>documentation</code> inside, named as in the manuscript.
        Type file names, one per line, to check them against Lakens’s rules:
      </p>
      <textarea
        aria-label="File names"
        className="lesson-text"
        rows={4}
        value={files}
        onChange={(e) => setFiles(e.target.value)}
      />
      <ul className="lesson-advice">
        {fileList.map((f, i) => {
          const problems = fileNameProblems(f.trim());
          return (
            <li key={i}>
              <code>{f.trim()}</code>: {problems.length === 0 ? 'fine' : problems.join('; ')}
            </li>
          );
        })}
      </ul>
      <p>
        Store data as UTF-8 .csv, not .txt or .rar; keep files that only commercial software can
        produce in a <code>raw</code> folder beside an open export. In spreadsheets, use one file
        per tab, no merged cells, blank rows or columns, and never let colour, comments or
        hyperlinks carry information. Every data file needs a <strong>codebook</strong> (one row per
        variable: the exact column name, a label, response options such as 1 = strongly disagree,
        the question wording, the missing-value code, reverse scoring), stored as .csv rather than
        Word or PDF.
      </p>
      <p>
        Keep data <strong>tidy</strong>: one header row, one variable per column, one observation
        per row. Check a header row (comma separated):
      </p>
      <input
        aria-label="Header row"
        className="lesson-text"
        value={header}
        onChange={(e) => setHeader(e.target.value)}
      />
      <ul className="lesson-advice">
        {columns.map((c, i) => {
          const problems = columnNameProblems(c);
          return (
            <li key={i}>
              <code>{c === '' ? '(empty)' : c}</code>:{' '}
              {problems.length === 0 ? 'fine' : problems.join('; ')}
            </li>
          );
        })}
      </ul>
      <p>
        Names should also be descriptive (<code>self_esteem_1</code> rather than <code>SE1</code>),
        a check no rule can make, and related columns should share a prefix with consistent numbers
        (<code>panas_1</code>, <code>panas_2</code>). Screen open-text answers for names, email
        addresses and IP addresses before sharing.
      </p>

      <h3>Organising and archiving</h3>
      <p>
        Lakens recommends the TIER protocol for the structure of a whole project. Store personal
        data safely, ask participants in the consent form for permission to share their data, and
        ask the library’s information specialists for help. GitHub does not guarantee long-term
        storage, so archive a stable copy in a repository: Zenodo can turn every GitHub release into
        a citable snapshot with a DOI. Archive when the manuscript is accepted, and add the DOI,
        which keeps working when web addresses change, to the proofs.
      </p>
      <p>
        Note: the chapter dates the OSF’s closure to new projects as November 16, 2026, and then
        says projects become read-only “after February 19” without a year (presumably 2027).
      </p>

      <h3>Test yourself</h3>
      <p>
        The chapter has no test-yourself section; these questions are our own, written from its
        text.
      </p>
      <MultipleChoice
        n={1}
        question="Your survey data carry participant IDs that your consent records link to email addresses. Can you share them on Zenodo under the GDPR?"
        options={[
          'Yes, the file has no names',
          'No: the data are pseudonymised, and Zenodo (CERN) is outside the GDPR',
          'Yes, if the files are zipped',
        ]}
        correct={1}
        explanation="Use PsychArchives, DataverseNL or a local repository, or anonymise the data fully."
      />
      <MultipleChoice
        n={2}
        question="Why does Lakens not recommend ResearchBox as the main OSF alternative, despite its usability?"
        options={['It is too new', 'It has no API', 'It has no anonymous links']}
        correct={1}
        explanation="Without an API, scripts and search tools cannot reach the data or its rich metadata."
      />
      <MultipleChoice
        n={3}
        question="Which file name follows all of Lakens’s rules?"
        options={['Study1_Data.csv', 'study-1_data.csv', 'study-01_data.csv', 'study-01.csv']}
        correct={2}
        explanation="Lowercase, leading zeroes, and a keyword (data) that tells a machine what the file is."
      />
      <MultipleChoice
        n={4}
        question="In which format should a codebook be stored?"
        options={['A Word document', 'A PDF', 'A .csv or spreadsheet with one row per variable']}
        correct={2}
        explanation="Word and PDF cannot be parsed reliably by software."
      />
      <MultipleChoice
        n={5}
        question="Why link to the data with a DOI rather than a GitHub URL?"
        options={[
          'DOIs are shorter',
          'A DOI is a persistent identifier for an archived copy; GitHub does not guarantee long-term storage',
          'Journals forbid URLs',
        ]}
        correct={1}
        explanation="Articles must stay traceable for decades."
      />
      <MultipleChoice
        n={6}
        question="Which practice makes a repository easiest for a script to download?"
        options={[
          'One 3 GB zip of everything, raw stimuli included',
          'Files under 100 MB, a repository under 500 MB, without material that code regenerates',
          'A link to a GitHub repository that also holds unrelated software',
        ]}
        correct={1}
        explanation="Lakens’s rule of thumb; bulky material that is not needed to reproduce the results can be left out."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        18, “FAIR data and code sharing” (
        <a
          href="https://lakens.github.io/statistical_inferences/18-fairdata.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the checkers and questions are
        our own.
      </Source>
    </>
  );
}
