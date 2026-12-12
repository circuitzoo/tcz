/** Measure the operations table without its previously calculated dimensions. */
export function measureCellSize(scrollEl: HTMLElement, tableEl: HTMLTableElement) {
	const containerWidth = scrollEl.clientWidth;
	if (containerWidth === 0) return null;

	const containerHeight = scrollEl.clientHeight;
	const [headerRow, ...bodyRows] = tableEl.rows;
	if (!headerRow) return null;

	const numDataCols = headerRow.cells.length - 1;
	const wasMeasured = tableEl.classList.contains('measured');
	// Previously applied widths on the sticky header also affect the body in auto layout.
	// Remove the sizing class from the whole table before reading its intrinsic size.
	tableEl.classList.remove('measured');
	try {
		const naturalHeaderWidth = headerRow.cells[0].getBoundingClientRect().width;
		const headerWidth = Math.min(Math.ceil(naturalHeaderWidth) + 8, Math.max(1, Math.floor(containerWidth / 2)));
		const dataWidths = Array.from(headerRow.cells).slice(1).map((cell) => cell.getBoundingClientRect().width);
		const fitDataWidth = numDataCols ? Math.floor((containerWidth - headerWidth) / numDataCols) : 0;
		const width = Math.max(Math.ceil(Math.max(0, ...dataWidths)), fitDataWidth);
		const naturalHeight = Math.max(headerRow.getBoundingClientRect().height, ...bodyRows.map((row) => row.getBoundingClientRect().height));
		const height = Math.max(Math.ceil(naturalHeight), Math.floor(containerHeight / tableEl.rows.length));

		return { width, height, headerWidth };
	} finally {
		tableEl.classList.toggle('measured', wasMeasured);
	}
}
