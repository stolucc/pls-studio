// Statistical inference, lesson 15: confirmation bias and organised scepticism, after Lakens (2022), Improving Your
// Statistical Inferences, chapter 16. Merton's norms, Wason's 2-4-8 task to play, pathological science, fabrication
// by students, Kish's shotgun, citation bias, and the practices of organised scepticism. The chapter has no
// test-yourself section, so the questions here are our own.

import { useState } from 'react';
import { fmt } from '../format';
import { shotgun, wasonTest, type WasonTest } from './confirmation';
import { Formula, MultipleChoice, Slider, Source } from './widgets';

const MERTON: [string, string][] = [
  ['Universalism', 'Claims are judged independently of who makes them'],
  ['Communism', 'Findings belong to the community; secrecy is its antithesis'],
  ['Disinterestedness', 'An institutional norm: claims must be truthful, as peers will check'],
  [
    'Organised scepticism',
    'Claims are accepted only after surviving empirical and logical scrutiny',
  ],
];

const PRACTICES: [string, string][] = [
  [
    'Error control',
    'A fixed alpha, set before the data (Gosset, Bross: a round 5% so that it cannot be gerrymandered)',
  ],
  ['Preregistration', 'Peers can check that analyses were planned before the data were seen'],
  [
    'Independent replication',
    'Others repeat the study, free of the original’s subtle quirks (but with their own motives)',
  ],
  [
    'Peer review',
    'Criticism from other points of view (Longino); anonymous, confidential, only as good as the peers; post-publication review on PubPeer',
  ],
  [
    'Double-checking',
    'Check every analysis, not only the disappointing ones (a co-pilot; Reason’s Swiss cheese)',
  ],
  [
    'Devil’s advocate',
    'An assigned critic, shielded from backlash; authentic dissent works better still',
  ],
  [
    'Adversarial collaboration',
    'Opponents design one study that settles their disagreement (the facial feedback multi-lab)',
  ],
  ['Red teams', 'Diverse critics who attack a project at every phase, before the data are in'],
  [
    'Blinding',
    'Double-blind studies, anonymised manuscripts, blind analysis with an unblinding party',
  ],
  [
    'Separating theorists and experimentalists',
    'As in particle physics: experimentalists rarely test their own theories',
  ],
  [
    'Multiple working hypotheses',
    'Chamberlin: be the parent of a family of hypotheses, fond of none (Platt’s strong inference)',
  ],
];

export function Inference15() {
  const [triple, setTriple] = useState({ a: '3', b: '6', c: '12' });
  const [tests, setTests] = useState<WasonTest[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [k, setK] = useState(1000);

  const parsed = [triple.a, triple.b, triple.c].map(Number);
  const valid =
    parsed.every((v) => Number.isFinite(v)) &&
    [triple.a, triple.b, triple.c].every((v) => v.trim() !== '');
  const shot = shotgun(k);
  const falsifying = tests.filter((t) => t.falsifies).length;

  return (
    <>
      <blockquote>
        The intensity of the conviction that a hypothesis is true has no bearing on whether it is
        true or not.
        <br />— Medawar (1979), <em>Advice to a Young Scientist</em>
      </blockquote>
      <p>
        Scientists are committed to their work, motivated to succeed and disappointed when they do
        not. Bacon described in 1620 how understanding “forces everything else to add fresh support
        and confirmation” to a proposition once laid down. Nickerson defines{' '}
        <strong>confirmation bias</strong> as the seeking or interpreting of evidence in ways that
        are partial to existing beliefs, expectations, or a hypothesis in hand.
      </p>
      <p>Merton saw four institutional imperatives as the ethos of science:</p>
      <div className="lesson-table-wrap">
        <table className="lesson-table lesson-compare">
          <tbody>
            {MERTON.map(([norm, text]) => (
              <tr key={norm}>
                <td>{norm}</td>
                <td>{text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        US scientists subscribe to these norms, say they follow them less themselves, and think
        others follow them less still (Anderson and colleagues). The Apollo scientists Mitroff
        interviewed all found the objective, disinterested scientist naive: “you put less priority
        on a piece of data that goes against you … you do it subconsciously”; yet commitment also
        keeps an idea from a premature death. Mahoney found scientists no more logical than others,
        sometimes dogmatic, and secretive until priority is secured. Science works anyway because it
        organises procedures against bias. Feynman: “you must not fool yourself — and you are the
        easiest person to fool.”
      </p>

      <h3>Wason’s 2-4-8 task</h3>
      <p>
        The numbers 2, 4, 8 follow a rule. Propose triples to test your idea of the rule; you hear
        whether each follows it. Guess the rule when you are sure.
      </p>
      <div className="lesson-controls">
        {(['a', 'b', 'c'] as const).map((key, i) => (
          <input
            key={key}
            aria-label={`Number ${i + 1}`}
            className="lesson-text lesson-number"
            inputMode="decimal"
            value={triple[key]}
            onChange={(e) => setTriple((t) => ({ ...t, [key]: e.target.value }))}
          />
        ))}
        <button
          className="btn"
          disabled={!valid}
          onClick={() => setTests((list) => [...list, wasonTest(parsed[0], parsed[1], parsed[2])])}
        >
          Test
        </button>
        <button className="btn ghost" onClick={() => setRevealed(true)}>
          Show the rule
        </button>
      </div>
      {tests.length > 0 && (
        <ul className="lesson-advice">
          {tests.map((t, i) => (
            <li key={i}>
              {t.triple.join(', ')}: {t.follows ? 'yes, follows the rule' : 'no'}
            </li>
          ))}
        </ul>
      )}
      {revealed && (
        <p>
          The rule is: <strong>any three numbers in increasing order</strong>. Of your{' '}
          {tests.length} tests, {falsifying} showed that doubling is not the rule: a triple that
          does not double but was accepted, or one that doubles but was not. An increasing doubling
          triple such as 3, 6, 12 can only confirm doubling. Most people test such triples,
          confirming the rule they have in mind; a triple such as 1, 2, 3, predicted to fail, tells
          you for certain that doubling is not the rule when it is accepted.
        </p>
      )}

      <h3>Confirmation bias in science</h3>
      <p>
        Langmuir’s “pathological science” (the Davis-Barnes effect, Blondlot’s N-rays) was observer
        error, exposed by sceptics who inspected the experiments: “no dishonesty involved”, only
        wishful thinking. Fisher showed that Mendel’s pea data fit his predictions implausibly well;
        why is still unclear. Students fabricate too: when a student asked classmates how they had
        done a hard replication assignment, 12 of 19 admitted fabricating data (Azrin and
        colleagues); Lakens’s own students fabricated surveys when the task was unreasonable, rather
        than say so. Tell a teacher or a confidential advisor instead.
      </p>
      <p>
        Kish warned in 1959 against “hunting with a shot-gun”: a thousand tosses of perfect coins
        give about fifty “significant” results.
      </p>
      <Slider label="Tests of true nulls" value={k} min={1} max={1000} step={1} onChange={setK} />
      <Formula>
        Expected significant at .05: {fmt(shot.expected, 1)}; chance of at least one:{' '}
        {fmt(shot.atLeastOne, 4)}
      </Formula>
      <p>
        Barber listed many experimenter and investigator effects in 1976; psychology took notice
        only with “False-positive psychology” (2011). <strong>Citation bias</strong> amplifies
        publication bias: significant results are cited more, criticism is left out, and friends and
        oneself are cited over rivals. The Hawthorne effect is cited despite the criticism of it; a
        short 1980 letter on rare addiction was cited as evidence that opioids are safe. Read what
        you cite, search systematically, and watch for persuasion tricks (Corneille and colleagues):
        citing weak work, overgeneralising, quoting out of context, downplaying limitations.
      </p>

      <h3>Organised scepticism</h3>
      <div className="lesson-table-wrap">
        <table className="lesson-table lesson-compare">
          <thead>
            <tr>
              <th>Practice</th>
              <th>How it counters bias</th>
            </tr>
          </thead>
          <tbody>
            {PRACTICES.map(([practice, text]) => (
              <tr key={practice}>
                <td>{practice}</td>
                <td>{text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Errors happen, and more often in the direction of the hypothesis: Friedlander recomputed his
        disappointing reliabilities and found them above .70, but would never have checked pleasing
        ones. Criticism hurts; try not to take it personally, as it is part of organised scepticism.
        The same motivations that bias scientists can also keep them at an idea long enough to make
        a discovery; science should be designed to harness them. Goethe (1792): we can never be too
        careful in avoiding hasty conclusions from experiments.
      </p>
      <p>
        Note: Lakens writes “In 1980 T. C. Chamberlin already observed…”, but the work he cites, and
        quotes, is Chamberlin’s 1890 paper on multiple working hypotheses.
      </p>

      <h3>Test yourself</h3>
      <p>
        The chapter has no test-yourself section; these questions are our own, written from its
        text.
      </p>
      <MultipleChoice
        n={1}
        question="Which test in Wason’s task can show that “each number doubles” is wrong?"
        options={['4, 8, 16', '10, 20, 40', '1, 2, 3', '3, 6, 12']}
        correct={2}
        explanation="It does not double; if it follows the rule, the doubling idea is falsified."
      />
      <MultipleChoice
        n={2}
        question="Which Mertonian norm says that claims are judged regardless of who makes them?"
        options={['Universalism', 'Communism', 'Disinterestedness', 'Organised scepticism']}
        correct={0}
        explanation="Communism concerns shared findings; organised scepticism, scrutiny."
      />
      <MultipleChoice
        n={3}
        question="Why is double-checking only disappointing results a problem?"
        options={[
          'It takes too long',
          'Errors that favour the hypothesis stay, so the errors left in the data are biased towards it',
          'It lowers power',
        ]}
        correct={1}
        explanation="Check all analyses, as Friedlander’s story shows."
      />
      <MultipleChoice
        n={4}
        question={`A researcher runs ${k} tests on data in which nothing is going on. How many significant results at .05 are expected?`}
        options={['0', `${fmt(shot.expected, 1)}`, `${fmt(k / 2, 1)}`]}
        correct={1}
        explanation={`k × .05; the chance of at least one is ${fmt(shot.atLeastOne, 3)}.`}
      />
      <MultipleChoice
        n={5}
        question="What does blind analysis do?"
        options={[
          'Participants do not know their condition',
          'Analysts work on data without the condition labels until an unblinding party',
          'Reviewers do not know who the authors are',
        ]}
        correct={1}
        explanation="The other two are double-blind studies and anonymised review."
      />
      <MultipleChoice
        n={6}
        question="Why might an authentic dissenter help a group more than an assigned devil’s advocate?"
        options={[
          'Dissenters are always right',
          'They hold the view and know its arguments, and cannot be dismissed as playing a role',
          'Devil’s advocates are forbidden in science',
        ]}
        correct={1}
        explanation="Nemeth and colleagues; a devil’s advocate also needs to be heard, not ceremonial."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        16, “Confirmation bias and organized skepticism” (
        <a
          href="https://lakens.github.io/statistical_inferences/16-confirmationbias.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the Wason game and the
        questions are our own.
      </Source>
    </>
  );
}
