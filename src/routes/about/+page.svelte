<script lang="ts">
	import stats from '../../../docs/zoo-statistics.json';
	import succinctnessTex from '../../../docs/zoo-succinctness-table.tex?url';
	import translationsTex from '../../../docs/zoo-translatability-table.tex?url';
	import queriesTex from '../../../docs/zoo-queries-table.tex?url';
	import transformationsTex from '../../../docs/zoo-transformations-table.tex?url';
	import paperGraphTex from '../../../docs/camera-ready/main-succinctness-graph.tex?url';
	import { initialGraphData } from '$lib/data/index.js';
	import MathText from '$lib/components/MathText.svelte';
	import { getGlobalRefNumber, getReferences } from '$lib/data/references.js';

	const paper = getReferences('kahdian2027tractable')[0];
	let copyStatus = $state('');

	async function copyCitation() {
		try {
			await navigator.clipboard.writeText(paper.bibtex ?? '');
			copyStatus = 'BibTeX copied.';
		} catch {
			copyStatus = 'Clipboard access is unavailable. Select and copy the entry below.';
		}
	}

	const definitions = (initialGraphData.definitions ?? []).filter((definition) =>
		['representation-language', 'succinctness-between-languages', 'succinctness-between-classes', 'tractability-of-an-operation'].includes(definition.id)
	);
	const aboutReferences = getReferences('Fargier_2013', 'kahdian2027tractable');
</script>

<svelte:head>
	<title>About - Tractable Circuit Zoo</title>
</svelte:head>

<div class="about-page">
	<header class="about-header">
		<a href="/" class="back-link">&lt;- Back to Zoo</a>
		<h1>Welcome to the Tractable Circuit Zoo</h1>
	</header>

	<main class="about-content">
		<section>
			<MathText
				as="p"
				text={`Boolean functions are one of the most basic objects in computer science, with countless applications demanding their efficient representation, manipulation, and querying. However, the \\emph{succinctness} of a representation is usually in tension with its \\emph{tractability} for manipulation and querying. The \\emph{tractable circuit zoo} catalogs known representation languages together with their relations in terms of succinctness and tractability. While research in the area spans many decades, lots of progress has been made just recently, and much work remains. We hope the zoo may serve as an open source survey of the area that grows as our understanding does.`}
			/>
		</section>

		<section id="citation" class="citation">
			<h2>Cite the Zoo</h2>
			<p>David Kahdian, Oliver Broadrick, Renato L. Geh, and Guy Van den Broeck.
				<em>A Tractable Circuit Zoo.</em> AAAI Conference on Artificial Intelligence (AAAI-27), 2027. Accepted, forthcoming.</p>
			<button type="button" class="copy-citation" onclick={copyCitation}>Copy BibTeX</button>
			<span role="status">{copyStatus}</span>
			<pre>{paper.bibtex}</pre>
		</section>

		<section>
			<h2>How results enter the Zoo</h2>
			<p>Maintainers explicitly record claims and their sources. The propagator derives additional entries from those claims, using rules such as transitivity of succinctness. Stripes mark entries inferred by the propagator. Many inferred entries already appear in the literature.</p>
			<p>The paper identifies and justifies its original mathematical contributions. The Zoo uses stripes to show how an entry was obtained. The bibliography and proof panels give its sources.</p>
			<p>Use Sandbox to try hypothetical claims and inspect their consequences. Select Review, then Contribute to have the Zoo validate your edits and open a GitHub pull request. Maintainers verify the mathematics and citations. The propagator supplies additional inferences and consistency checks.</p>
		</section>

		<section>
			<h2>Coverage</h2>
			<p>The Zoo lists {stats.languages} language entries and {stats.claimUnits.toLocaleString('en-US')} claim units across succinctness, queries, and transformations. Of those, {stats.closedClaims.toLocaleString('en-US')} are established and {stats.openClaims} are open. The propagator inferred {stats.inferredClaimUnits.toLocaleString('en-US')} of the established units ({stats.propagatedPercentage}%), with a further {stats.batchClaimUnits} instances of recorded batch claims.</p>
			<p>The propagator produced {stats.generatedCertificates.toLocaleString('en-US')} size and tractability certificates. Polynomial-time translation has {stats.translations.closedClaims} closed and {stats.translations.openClaims} open entries, with {stats.translations.generatedCertificates} generated certificates.</p>
			<ul class="publication-tables" aria-label="Download LaTeX publication material">
				<li><a href={paperGraphTex} download="main-succinctness-graph.tex">AAAI figure</a></li>
				<li><a href={succinctnessTex} download="zoo-succinctness-table.tex">Succinctness</a></li>
				<li><a href={translationsTex} download="zoo-translatability-table.tex">Translatability</a></li>
				<li><a href={queriesTex} download="zoo-queries-table.tex">Queries</a></li>
				<li><a href={transformationsTex} download="zoo-transformations-table.tex">Transformations</a></li>
			</ul>
		</section>

		<section>
			<h2>Central concepts</h2>
			{#each definitions as definition}
				<h3>{definition.title}</h3>
				<MathText as="p" text={definition.statement} />
			{/each}
		</section>

		<section class="references-section">
			<h2>
				References
				<a class="full-bibliography-link" href="/bibliography">(full bibliography)</a>
			</h2>

			<ol class="reference-list">
				{#each aboutReferences as reference}
					<li class="reference-item">
						<span class="reference-number" title={`Reference ${getGlobalRefNumber(reference.id) ?? '?'}`}>
							[{getGlobalRefNumber(reference.id) ?? '?'}]
						</span>
						{#if reference.href && reference.href !== '#'}
							<a
								class="reference-link"
								href={reference.href}
								target="_blank"
								rel="noreferrer noopener"
							>
								{reference.title}
							</a>
						{:else}
							<span>{reference.title}</span>
						{/if}
					</li>
				{/each}
			</ol>
		</section>
	</main>
</div>

<style>
	.about-page {
		max-width: 48rem;
		margin: 0 auto;
		padding: 2rem 1.5rem;
		color: #334155;
	}

	.citation {
		padding: 1rem;
		border: 1px solid #cbd5e1;
		border-radius: 0.5rem;
	}

	.citation pre {
		margin-top: 0.75rem;
		padding: 0.75rem;
		overflow: auto;
		background: #f1f5f9;
		font-size: 0.8125rem;
	}

	.publication-tables {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1rem;
		margin-top: 0.5rem;
	}

	.publication-tables a {
		color: #1d4ed8;
		text-decoration: underline;
	}

	.copy-citation {
		margin-top: 0.5rem;
		padding: 0.375rem 0.625rem;
		border: 1px solid #cbd5e1;
		border-radius: 0.375rem;
	}

	.about-header {
		margin-bottom: 2rem;
	}

	.back-link {
		display: inline-block;
		margin-bottom: 1rem;
		color: #2563eb;
		text-decoration: none;
		font-size: 0.875rem;
	}

	.back-link:hover {
		text-decoration: underline;
	}

	h1 {
		font-size: 1.75rem;
		font-weight: 700;
		color: #0f172a;
		margin: 0;
	}

	h2 {
		font-size: 1.125rem;
		font-weight: 600;
		color: #1e293b;
		margin: 0 0 0.5rem;
	}

	.about-content section {
		margin-bottom: 1.5rem;
	}

	p {
		line-height: 1.65;
		margin: 0 0 0.75rem;
		color: #475569;
	}

	.about-content :global(.math-text) {
		line-height: 1.65;
		margin: 0 0 0.75rem;
		color: #475569;
	}

	a {
		color: #2563eb;
		text-decoration: none;
	}

	a:hover {
		text-decoration: underline;
	}

	.references-section {
		border-top: 1px solid #e2e8f0;
		padding-top: 1rem;
	}

	.full-bibliography-link {
		font-size: 0.8125rem;
		font-weight: 500;
		margin-left: 0.35rem;
	}

	.reference-list {
		display: grid;
		gap: 0.55rem;
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.reference-item {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0.5rem;
		color: #475569;
		font-size: 0.875rem;
		line-height: 1.5;
	}

	.reference-number {
		color: #0f172a;
		font-weight: 600;
	}

	.reference-link {
		overflow-wrap: anywhere;
	}
</style>
