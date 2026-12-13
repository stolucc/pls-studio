// The numbers of classes a mixture card could not estimate, with the package's message; the other solutions are
// shown as usual (growth mixture models, latent class analysis).

import { c, Table } from '../components/results/Table';

export function ClassFailures({
  failed,
  pkg,
  file,
}: {
  failed: { k: number; message: string }[] | undefined;
  pkg: string;
  file: string;
}) {
  if (!failed?.length) return null;
  return (
    <Table
      title="Numbers of classes that could not be estimated"
      file={file}
      columns={['Classes', `${pkg}’s message`]}
      rows={failed.map((f) => [c(f.k, undefined, 0), c(f.message)])}
      note="Too few cases for that many classes, or a class that empties during estimation; the other solutions are unaffected. Choose fewer classes."
    />
  );
}
