<script lang="ts">
  import MathText from './MathText.svelte';
  import { QUERIES, TRANSFORMATIONS } from '$lib/data/operations.js';
  import type { GraphData, PropagationProof } from '$lib/types.js';

  let { proof, graphData }: { proof?: PropagationProof; graphData: GraphData } = $props();

  const names = $derived(new Map(graphData.languages.map((language) => [language.id, language.name])));
  const relationLabels = {
    leP: 'Polynomial size bound', leQ: 'Quasipolynomial size bound',
    notLeP: 'Polynomial size lower bound', notLeQ: 'Quasipolynomial size lower bound',
    transP: 'Polynomial-time translation', notTransP: 'Polynomial-time translation ruled out'
  };
</script>

{#if proof?.premises.length}
  {#key proof}
  <details class="my-2 text-sm text-slate-700" data-proof-premises>
    <summary class="cursor-pointer">Proof premises</summary>
    <ul class="mt-1 list-disc pl-5">
      {#each proof.premises as premise}
        <li>
          {#if 'languageId' in premise}
            <a class="underline" href={'/#op/' + encodeURIComponent(premise.languageId) + '/' + encodeURIComponent(premise.op)}>
              {QUERIES[premise.op]?.label ?? TRANSFORMATIONS[premise.op]?.label ?? premise.op}
              {premise.kind === 'notSupportsP' ? 'lower bound for' : 'in'}
              <MathText text={names.get(premise.languageId) ?? premise.languageId} />
            </a>
          {:else}
            <a class="underline" href={'/#edge/' + encodeURIComponent(premise.sourceId) + '/' + encodeURIComponent(premise.targetId)}>
              {relationLabels[premise.kind]} from <MathText text={names.get(premise.sourceId) ?? premise.sourceId} />
              to <MathText text={names.get(premise.targetId) ?? premise.targetId} />
            </a>
          {/if}
        </li>
      {/each}
    </ul>
  </details>
  {/key}
{/if}
