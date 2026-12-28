# Christensen & Golino (2021) BAPQ correlation matrix

`bapq-christensen-golino-2021.json` holds the 36 × 36 correlation matrix of the Broad Autism Phenotype
Questionnaire (BAPQ) items, completed by mothers and fathers (n = 5659) of children with an autism spectrum
disorder in the Simons Simplex Collection, taken unchanged from `bapq.RData` (sha256 72826a6d8882f4503541573a4b75617a2ab863b6152aebe6e8c12811a7cb3c35) on the
authors' OSF project (file sy9rv, https://osf.io/sy9rv/; project https://osf.io/wxdk7/), licensed CC BY 4.0
(https://creativecommons.org/licenses/by/4.0/). The item names are the article's (theoretical factor and item
number: A aloof, P pragmatic language, R rigid).

Christensen, A. P., & Golino, H. (2021). Estimating the stability of psychological dimensions via bootstrap
exploratory graph analysis: A Monte Carlo simulation and tutorial. *Psych*, 3(3), 479–500.
https://dx.doi.org/10.3390/psych3030032

The test `src/rengine/christensenGolino2021.webr.test.ts` checks the EGA card's dimensions from this matrix
(section 7, Figure 4) and its bootEGA frequencies and item stability (Tables 2 and 4).
