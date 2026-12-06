// Statistical inference, lesson 14: research integrity, after Lakens (2022), Improving Your Statistical Inferences,
// chapter 15. Codes of conduct and research waste, questionable research practices (the survey rates from his
// figure), fabrication, falsification and plagiarism, consent and privacy, conflicts of interest, and research
// ethics; his open questions with his suggested answers, and multiple-choice questions of our own.

import { useState } from 'react';
import { fmt } from '../format';
import { FRANCO, QRP_PRACTICES, fileDrawer, qrpRates } from './integrity';
import { Intervals, MultipleChoice, Source } from './widgets';

const PRINCIPLES = [
  'honesty',
  'transparency',
  'scrupulousness',
  'accountability',
  'reliability',
  'respect',
  'independence',
];

/** Lakens's open questions; those with a suggested answer in the chapter show it on request. */
const OPEN_QUESTIONS: { q: string; a?: string }[] = [
  {
    q: 'Define data fabrication in one sentence, starting “Data fabrication is any process through which”. It should cover every dishonest form, but not honest ones such as simulating data.',
    a: 'Data fabrication is any process through which data are generated that can pass for real data, but that are not based on real underlying observations that were actually made by a researcher, and that are nevertheless presented as if they are based on real observations.',
  },
  {
    q: 'A participant typed an age of 117, probably meaning 17: may you change it? And may you change a reliably clocked browsing time of 117 s to 17 s when that makes your predicted difference significant? What is the difference, and what must you report?',
    a: 'In the second case the change serves the outcome you want, and lacks what the Dutch code requires: “explicit and proper justification”. If you report a mean age after changing 117 to 17, say what you changed and why (the value was very probably a typo).',
  },
  {
    q: 'How morally acceptable is it to share only the experiments that, after looking at the results, supported your predictions?',
  },
  {
    q: 'And to share only the experiments that, after looking at the data, you judge to have been well designed?',
  },
  {
    q: 'And, in one experiment with several dependent variables analysed in several ways, to share only the analyses that supported your predictions?',
  },
  {
    q: 'Pickett and Roche found that 71% of the public think selective reporting is morally unacceptable, and 73% want a funding ban for it. Is the gap between practice and public opinion a problem?',
  },
  {
    q: 'What are the benefits of questionable research practices?',
    a: 'Researchers are biased towards support for their hypotheses; they are rewarded far more for results that “work”; journals are less likely to accept null results; a coherent story of significant results is easier to publish. The benefits go to individual scientists, in the short run.',
  },
  {
    q: 'What are their downsides?',
    a: 'For the scientist, colleagues may find out (loss of prestige, or even the job), and failed replications hurt. For society, research is less reliable than it should be; for science, its reputation and the trust placed in it suffer. The costs fall on society, in the long run.',
  },
];

export function Inference14() {
  const [practice, setPractice] = useState(0);
  const rates = qrpRates(practice);
  const nul = fileDrawer(FRANCO.null);
  const strong = fileDrawer(FRANCO.strong);

  return (
    <>
      <p>
        <strong>Good research practices</strong> are professional standards that maximise the
        quality and reliability of research. In the abstract they hardly change, but their
        implementation does: sharing all data was hard before the internet and is now expected.{' '}
        <strong>Research integrity</strong> rests on professional standards;{' '}
        <strong>research ethics</strong> on moral principles: autonomy (informed consent,
        truthfulness, confidentiality), beneficence, non-maleficence (no harmful or too burdensome
        research) and justice.
      </p>
      <p>
        Codes of conduct (the European code, the Netherlands code) are living documents built on{' '}
        {PRINCIPLES.slice(0, -1).join(', ')} and {PRINCIPLES[PRINCIPLES.length - 1]}. The Dutch code
        asks for research “of scientific, scholarly and/or societal relevance” and a design that can
        answer the question: avoid <strong>research waste</strong> (Chalmers and Glasziou): the
        wrong questions, unnecessary or poorly designed studies, results not reported, and biased or
        unusable reports. Share data where possible, with consent forms that allow it (the GDPR).
        Pressuring people you supervise to break the code itself breaks the code; talk to a
        confidential advisor about problems you see. Breaking the code pays the individual now and
        costs everyone later: a social dilemma.
      </p>

      <h3>Questionable research practices</h3>
      <p>
        Most “questionable” research practices are not questionable at all: they violate the
        requirement that methods, analyses and conclusions not be determined by non-scientific
        interests, such as wanting to publish. Many researchers admit to them at least once in their
        career, although coding of open answers suggests a lot of measurement error. The rates from
        the surveys Lakens collected:
      </p>
      <div className="lesson-controls">
        <select
          aria-label="Practice"
          className="lesson-text"
          value={practice}
          onChange={(e) => setPractice(Number(e.target.value))}
        >
          {QRP_PRACTICES.map((p, i) => (
            <option key={p} value={i}>
              {p}
            </option>
          ))}
        </select>
      </div>
      <Intervals
        rows={rates.map((r) => ({ label: r.survey, est: r.rate, lo: 0, hi: r.rate }))}
        lo={0}
        hi={100}
        labelWidth={130}
        xLabel="Admitted at least once (%)"
        title={`${QRP_PRACTICES[practice]}: ${rates.length} surveys, from ${fmt(
          Math.min(...rates.map((r) => r.rate)),
          1,
        )}% to ${fmt(Math.max(...rates.map((r) => r.rate)), 1)}%`}
      />
      <p>
        Selective publication goes against “do justice to all research results obtained”; Registered
        Reports help. Flexible analysis (selected conditions, measures, covariates) inflates the
        Type 1 error rate; preregistration makes it visible, and sequential analysis replaces
        optional stopping. When in doubt, report your decisions transparently.
      </p>
      <p>
        Selective reporting is common. Franco, Malhotra and Simonovits followed the studies run in
        the TESS survey programme:
      </p>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>Results</th>
              <th>Not written up</th>
              <th>Written, not published</th>
              <th>Published</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Null ({nul.n})</td>
              <td>
                {FRANCO.null.unwritten} ({fmt(nul.unwritten, 0)}%)
              </td>
              <td>{FRANCO.null.unpublished}</td>
              <td>
                {FRANCO.null.published} ({fmt(nul.published, 0)}%)
              </td>
            </tr>
            <tr>
              <td>Strong ({strong.n})</td>
              <td>
                {FRANCO.strong.unwritten} ({fmt(strong.unwritten, 0)}%)
              </td>
              <td>{FRANCO.strong.unpublished}</td>
              <td>
                {FRANCO.strong.published} ({fmt(strong.published, 0)}%)
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Note: Lakens writes that Franco and colleagues “examined what happened to 106 studies”, but
        the counts he gives add up to {nul.n + strong.n} for the null and strong results alone; the
        paper analysed 221 studies, the other {221 - nul.n - strong.n} with mixed results.
      </p>

      <h3>Fabrication, falsification and plagiarism</h3>
      <p>
        <strong>Fabrication</strong> is making up results and recording them as real;{' '}
        <strong>falsification</strong> is manipulating research, data included, without scientific
        justification. Both can be hard to prove when records are poor (Cahalan makes a strong case
        that Rosenhan’s “On being sane in insane places” was largely made up). A Dutch survey
        estimated their prevalence at about 4%. Small cases count too: guessing two forgotten ages
        from memory is fabrication; say instead that a mistake was made. Simulating data for a power
        analysis is fine, as long as it is never presented as real. <strong>Plagiarism</strong> is
        using others’ work without credit; recycling your own text is debated, acceptable in a
        methods section with a citation (COPE), not to inflate your publication count. Poor
        mentoring, unfair reviewing and poor note-taking are questionable too.
      </p>

      <h3>Consent, privacy and conflicts of interest</h3>
      <p>
        A consent form explains the goal, that participation is voluntary and can stop at any time,
        risks and benefits, privacy, and whom to contact. Under the GDPR consent is the legal basis
        for using personal data: name the data controller and the data protection officer, the
        participants’ rights, and where and how long data are stored and shared. Special categories
        (ethnic origin, political or religious views, genetic or biometric data, sex life or
        orientation) need explicit consent and a research need. Remove identifiers before sharing,
        also from the first version in a version-control history.
      </p>
      <p>
        A <strong>conflict of interest</strong> is a personal interest in the outcome that may
        compete with doing good research: consulting for the company whose drug you evaluate,
        working for an advocacy group, even the career value of a significant result, or reviewing
        the work of a close friend or a rival. Having one is not a violation; hiding it is. Declare
        it.
      </p>

      <h3>Research ethics</h3>
      <p>
        Ethical review boards (ERB or IRB; METC for medical and separate committees for animal
        research) balance protecting participants against enabling useful research. The Declaration
        of Helsinki, built on the Nuremberg Code that followed the Nazi experiments, stresses
        self-determination and informed decisions. The Tuskegee study left 400 African American men
        with syphilis untreated and undiagnosed, without consent, for 40 years. Even low-risk
        studies weigh harm (negative stimuli, painful memories) against benefit and look for
        alternatives; deception needs a <strong>debriefing</strong>; and confidentiality needs
        special care with open answers in shared data.
      </p>

      <h3>Open questions</h3>
      <p>
        Lakens’s assignment asks you to think, and to grade yourself against his suggested answers
        where he gives them.
      </p>
      <ol>
        {OPEN_QUESTIONS.map((item) => (
          <li key={item.q}>
            {item.q}
            {item.a ? (
              <details>
                <summary>Lakens’s suggested answer</summary>
                {item.a}
              </details>
            ) : (
              <em> (Your own opinion; not graded.)</em>
            )}
          </li>
        ))}
      </ol>

      <h3>Test yourself</h3>
      <p>These multiple-choice questions are our own.</p>
      <MultipleChoice
        n={1}
        question="Which is a matter of research ethics rather than research integrity?"
        options={[
          'Reporting all conditions of an experiment',
          'Not harming participants (non-maleficence)',
          'Rounding p = .054 down to .05',
        ]}
        correct={1}
        explanation="Ethics rests on moral principles; the other two break professional standards."
      />
      <MultipleChoice
        n={2}
        question="You forgot to record the age of two participants. What should you do?"
        options={[
          'Fill in their ages from memory',
          'Use the mean age of the others without saying so',
          'Report the ages as missing and say a mistake was made',
        ]}
        correct={2}
        explanation="Guessing values and reporting them as observed is fabrication."
      />
      <MultipleChoice
        n={3}
        question="Is simulating a data set for a power analysis fabrication?"
        options={[
          'Yes, the data are not real',
          'No, as long as the simulated data are never presented as real observations',
        ]}
        correct={1}
        explanation="Fabrication is presenting made-up data as real."
      />
      <MultipleChoice
        n={4}
        question="You are asked to review a grant proposal by a close friend. What does the code of conduct ask?"
        options={[
          'Decline without explanation',
          'Declare the conflict of interest, so that another reviewer can be found',
          'Review it, being extra critical to compensate',
        ]}
        correct={1}
        explanation="A conflict of interest is not a violation; failing to disclose it is."
      />
      <MultipleChoice
        n={5}
        question="Of TESS studies with null results, how many were never written up?"
        options={['About 4%', 'About 20%', 'About 65%']}
        correct={2}
        explanation={`${FRANCO.null.unwritten} of ${nul.n}, against ${FRANCO.strong.unwritten} of ${strong.n} with strong results.`}
      />
      <MultipleChoice
        n={6}
        question="You share your data on GitHub after removing participants’ names in a new commit. What is the problem?"
        options={[
          'None',
          'The names are still in the repository’s history',
          'GitHub does not allow data',
        ]}
        correct={1}
        explanation="Remove identifiers before the first version that will be shared."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        15, “Research integrity” (
        <a
          href="https://lakens.github.io/statistical_inferences/15-researchintegrity.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0, including the survey rates of
        his figure and his open questions and suggested answers; the multiple-choice questions are
        our own.
      </Source>
    </>
  );
}
