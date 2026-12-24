// What LaTeX commands stand for. The check uses this file too, to name the commands that PRISM does not know.

/** Accents, as the characters that Unicode puts behind a letter. */
export const accents: Record<string, string> = {
  '`': '\u0300', "'": '\u0301', '^': '\u0302', '~': '\u0303', '=': '\u0304', u: '\u0306', '.': '\u0307', '"': '\u0308', r: '\u030a',
  H: '\u030b', v: '\u030c', d: '\u0323', c: '\u0327', k: '\u0328', b: '\u0331', t: '\u0361',
};

const pairs = (text: string, separator = /\s+/): Record<string, string> => Object.fromEntries(text.trim().split(separator).map((pair) => pair.split(':') as [string, string]));

/** Journals in the BibTeX of NASA ADS, which astronomers copy from there. */
const journals = pairs(`aj:Astronomical Journal
actaa:Acta Astronomica
araa:Annual Review of Astronomy and Astrophysics
apj:Astrophysical Journal
apjl:Astrophysical Journal Letters
apjs:Astrophysical Journal Supplement Series
ao:Applied Optics
apss:Astrophysics and Space Science
aap:Astronomy & Astrophysics
aapr:Astronomy and Astrophysics Review
aaps:Astronomy and Astrophysics Supplement Series
baas:Bulletin of the American Astronomical Society
gca:Geochimica et Cosmochimica Acta
grl:Geophysical Research Letters
icarus:Icarus
jcap:Journal of Cosmology and Astroparticle Physics
jgr:Journal of Geophysical Research
mnras:Monthly Notices of the Royal Astronomical Society
na:New Astronomy
nar:New Astronomy Reviews
nat:Nature
nphysa:Nuclear Physics A
pasa:Publications of the Astronomical Society of Australia
pasj:Publications of the Astronomical Society of Japan
pasp:Publications of the Astronomical Society of the Pacific
physrep:Physics Reports
physscr:Physica Scripta
planss:Planetary and Space Science
pra:Physical Review A
prb:Physical Review B
prc:Physical Review C
prd:Physical Review D
pre:Physical Review E
prl:Physical Review Letters
procspie:Proceedings of SPIE
qjras:Quarterly Journal of the Royal Astronomical Society
solphys:Solar Physics
ssr:Space Science Reviews`, /\n/);

/** Letters and signs that work in running text. */
export const symbols: Record<string, string> = {
  ...journals,
  ...pairs(`o:ø O:Ø l:ł L:Ł ss:ß SS:ẞ ae:æ AE:Æ oe:œ OE:Œ aa:å AA:Å i:ı j:ȷ dh:ð DH:Ð dj:đ DJ:Đ th:þ TH:Þ ng:ŋ NG:Ŋ
    textendash:– textemdash:— textquoteleft:‘ textquoteright:’ textquotedblleft:“ textquotedblright:” textquotesingle:' textquotedbl:"
    textregistered:® textcopyright:© copyright:© texttrademark:™ textdegree:° textcelsius:℃ textbullet:• textperiodcentered:· textellipsis:…
    ldots:… dots:… textasciitilde:~ textasciicircum:^ textunderscore:_ textbackslash:\\ textbar:| textless:< textgreater:> textdollar:$
    textpercent:% textampersand:& textbraceleft:{ textbraceright:} texttimes:× textpm:± textmu:µ textohm:Ω texteuro:€ euro:€ pounds:£ S:§ P:¶
    slash:/ LaTeX:LaTeX TeX:TeX BibTeX:BibTeX &:& %:% $:$ #:# _:_ {:{ }:}`),
  ' ': ' ', ',': ' ', ';': ' ', ':': ' ', '\\': ' ', '\n': ' ', quad: ' ', newline: ' ', textvisiblespace: ' ', '-': '', '/': '', '!': '', '@': '', protect: '', noindent: '', textcolon: ':',
};

/** Commands whose text stays as it is, or loses only its font. */
export const wrappers = new Set(
  'text textrm textsf texttt textup textmd textnormal mbox hbox fbox uline underline url path nolinkurl bibinfo natexlab ensuremath operatorname mathrm mathit mathbf mathsf mathtt boldsymbol bm mathcal mathscr mathfrak relax rm it bf em sc tt sf sl bfseries itshape scshape ttfamily normalfont upshape tiny small large'.split(' '),
);

/** Commands that leave nothing on a web page, together with what follows in braces. */
export const dropped = new Set('cite citep citet citealt citeauthor citeyear footnote label ref vspace hspace noopsort color raisebox'.split(' '));

/** Signs that LaTeX only allows in formulas. */
export const mathSymbols: Record<string, string> = pairs(`
  alpha:α beta:β gamma:γ delta:δ epsilon:ϵ varepsilon:ε zeta:ζ eta:η theta:θ vartheta:ϑ iota:ι kappa:κ lambda:λ mu:μ nu:ν xi:ξ pi:π rho:ρ
  sigma:σ tau:τ upsilon:υ phi:φ varphi:φ chi:χ psi:ψ omega:ω Gamma:Γ Delta:Δ Theta:Θ Lambda:Λ Xi:Ξ Pi:Π Sigma:Σ Upsilon:Υ Phi:Φ Psi:Ψ Omega:Ω
  ell:ℓ hbar:ℏ partial:∂ nabla:∇ infty:∞ prime:′ circ:° degree:° dagger:† ddagger:‡ ast:* star:⋆ bullet:• forall:∀ exists:∃ emptyset:∅ Re:ℜ Im:ℑ aleph:ℵ
  langle:⟨ rangle:⟩ lfloor:⌊ rfloor:⌋ lceil:⌈ rceil:⌉ vert:| Vert:‖ |:‖ mid:| backslash:\\ {:{ }:} %:% $:$ #:# &:& _:_ sum:∑ prod:∏ int:∫ angle:∠ triangle:△ perp:⊥ odot:⊙ checkmark:✓ varnothing:∅ ldots:… dots:… cdots:⋯`);

/** The same, but with a space on both sides. */
export const mathRelations: Record<string, string> = pairs(`
  times:× pm:± mp:∓ cdot:· div:÷ le:≤ leq:≤ leqslant:≤ ge:≥ geq:≥ geqslant:≥ ll:≪ gg:≫ ne:≠ neq:≠ approx:≈ sim:∼ simeq:≃ cong:≅ equiv:≡ propto:∝
  lesssim:≲ gtrsim:≳ to:→ rightarrow:→ leftarrow:← leftrightarrow:↔ Rightarrow:⇒ Leftrightarrow:⇔ mapsto:↦ in:∈ notin:∉ subset:⊂ subseteq:⊆ supset:⊃ cup:∪ cap:∩
  wedge:∧ vee:∨ oplus:⊕ otimes:⊗ parallel:∥ setminus:∖ rightleftharpoons:⇌`);

export const mathFunctions = new Set('log ln exp sin cos tan sinh cosh tanh arg max min sup inf lim det dim ker Pr deg gcd poly'.split(' '));

export const doubleStruck: Record<string, string> = pairs('R:ℝ N:ℕ Z:ℤ Q:ℚ C:ℂ P:ℙ E:𝔼 H:ℍ F:𝔽 S:𝕊 T:𝕋 1:𝟙');

/** Whether PRISM shows what a command in running text means, and not only its name. */
export const isKnownCommand = (name: string) =>
  [accents, symbols, mathSymbols, mathRelations].some((table) => Object.hasOwn(table, name)) || wrappers.has(name) || dropped.has(name) || ['enquote', 'mkbibquote', 'textsl', 'href'].includes(name);
