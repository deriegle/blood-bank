// Standalone previews use the document. The homepage stays alive across hash navigation.
export const spinPage = document.querySelector('#spin-page')?.content
export const landing = (spinPage ?? document).querySelector('main')
