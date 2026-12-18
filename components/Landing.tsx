import type { CSSProperties } from "react";

// Página de vendas do Desafio Quality Yoga. Textos e desenhos da aula saem do e-book: mudou o PDF, mude aqui.
// "e-book" e "e-mail" levam um U+2060 invisível depois do hífen para não quebrar a linha ali.
const COMPRAR = "Comprar por R$\u00a027,90";

const AULA = [
  { nome: "Montanha", min: 2, img: "montanha", dose: "Mantenha por 15 a 20 segundos; descanse e repita.",
    tapete: ["Pés na largura do quadril.", "Deixe os braços ao lado.", "Olhe à frente e respire."],
    cadeira: ["Sente-se com os pés no chão.", "Apoie as mãos nas coxas.", "Cresça suavemente o tronco."],
    cuidado: "Não trave os joelhos nem force a coluna." },
  { nome: "Saudação ao céu", min: 3, img: "saudacao", dose: "Repita lentamente, com pausas.",
    tapete: ["Comece na montanha.", "Inspire e eleve os braços.", "Expire e abaixe os braços."],
    cadeira: ["Pés bem apoiados no chão.", "Inspire e eleve os braços.", "Expire e abaixe os braços."],
    cuidado: "Eleve os braços só até onde for confortável." },
  { nome: "Alongamento lateral", min: 3, img: "lateral", dose: "Fique 5 a 10 segundos de cada lado e alterne.",
    tapete: ["Mão direita na coxa direita.", "Eleve o braço esquerdo.", "Incline-se levemente à direita."],
    cadeira: ["Mão direita na coxa direita.", "Eleve o braço esquerdo.", "Incline-se levemente à direita."],
    cuidado: "Sem puxar o pescoço ou forçar a inclinação." },
];

const SEMANAS = [
  { nome: "Despertar e soltar", dias: ["Recomeço", "Coluna", "Ombros", "Quadril", "Pernas", "Descanso", "Integração"] },
  { nome: "Fortalecer com leveza", dias: ["Postura", "Pernas", "Glúteos", "Centro", "Braços", "Equilíbrio", "Integração"] },
  { nome: "Equilíbrio e energia", dias: ["Energia", "Equilíbrio", "Mover", "Calma", "Descanso", "Vitalidade", "Celebre"] },
];

const SITUACOES = [
  ["O dia não deixa tempo", "Cada aula tem 10 minutos e já vem pronta. É só abrir na página do dia."],
  ["Descer ao chão é difícil", "Todo movimento tem a versão na cadeira. Dá para fazer a aula inteira sentada."],
  ["Nunca fiz yoga", "Você segue um desenho, três passos curtos e um cuidado. Não precisa saber nada antes."],
  ["Sempre paro no meio", "Perdeu um dia? Retome quando puder. O guia foi escrito para isso."],
];

const PAGINAS = [
  { img: "como-usar", h: 1011, legenda: "Como usar o guia", alt: "Página do e-⁠book que explica a rotina de 10 minutos e as versões no tapete e na cadeira" },
  { img: "mapa-21-dias", h: 1011, legenda: "Mapa para marcar cada dia", alt: "Página do e-⁠book com o mapa dos 21 dias, dividido em três semanas" },
  { img: "pausa-semana-1", h: 1011, legenda: "Pausa no fim da semana", alt: "Página do e-⁠book com perguntas para anotar como você está se sentindo" },
  { img: "certificado", h: 1075, legenda: "Certificado simbólico", alt: "Página do e-⁠book com o certificado simbólico de conclusão" },
];

const DUVIDAS = [
  ["É vídeo ou e-⁠book? Como recebo?", "É um e-⁠book em PDF, de 52 páginas, com desenhos e textos. Não são videoaulas. O link chega no seu e-⁠mail depois da confirmação do pagamento e abre no celular, no tablet ou no computador."],
  ["Nunca fiz yoga. Consigo acompanhar?", "Sim. Cada movimento tem desenho e três passos curtos, e a primeira semana começa bem suave."],
  ["Tenho dor nas costas ou nos joelhos. Posso fazer?", "Converse com seu médico antes de começar, principalmente se tiver hipertensão, osteoporose, hérnia, cirurgia recente ou dor forte. Os movimentos são suaves e todos têm versão na cadeira. Pare se sentir dor, tontura ou mal-estar."],
  ["Do que eu preciso?", "De uma cadeira firme, sem rodinhas, e de roupa confortável. Para a versão no tapete, use um tapete ou uma superfície antiderrapante."],
  ["Por quanto tempo tenho acesso?", "O e-⁠book é seu. Baixe, guarde e refaça os 21 dias quantas vezes quiser."],
  ["E se eu não gostar?", "Peça o reembolso em até 7 dias e devolvemos 100% do valor."],
];

function Versao({ tipo, m }: { tipo: "tapete" | "cadeira"; m: (typeof AULA)[number] }) {
  return (
    <div className={`lp-versao lp-${tipo}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/ebook/${m.img}-${tipo}.webp`} width={436} height={436} alt={`${m.nome}, ${tipo === "tapete" ? "no tapete" : "na cadeira"}`} decoding="async" />
      <ol>{m[tipo].map((p) => <li key={p}>{p}</li>)}</ol>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="lp">
      <header className="lp-topo">
        <div className="lp-caixa">
          <p className="lp-marca">Quality Yoga</p>
          <a className="lp-botao lp-botao-menor" href="#planos">Comprar<span>&nbsp;por R$&nbsp;27,90</span></a>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-hero-texto">
            <h1>Dez minutos de yoga por&nbsp;dia, no tapete ou na cadeira</h1>
            <p className="lp-sub">Um e-⁠book ilustrado para mulheres de 40+ voltarem a se movimentar em casa: 21 aulas curtas, com o desenho de cada passo.</p>
            <div className="lp-acao">
              <a className="lp-botao" href="#planos">{COMPRAR}</a>
              <p>Preço de lançamento, antes <s>R$&nbsp;54,90</s>. Você tem 7 dias de garantia.</p>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="lp-hero-arte" src="/ebook/hero.webp" srcSet="/ebook/hero-780.webp 780w, /ebook/hero.webp 1400w" sizes="(max-width: 860px) 100vw, 52vw" width={1400} height={1267} fetchPriority="high" alt="Ilustração da capa do e-⁠book: mulher de cabelos grisalhos sentada no tapete, com os braços erguidos diante do sol" />
        </section>

        <section className="lp-secao" id="por-dentro" aria-labelledby="aula-titulo">
          <div className="lp-caixa lp-aula">
            <input className="lp-radio" type="radio" name="versao" id="v-tapete" defaultChecked />
            <input className="lp-radio" type="radio" name="versao" id="v-cadeira" />
            <div className="lp-aula-cabeca">
              <div>
                <h2 id="aula-titulo">Experimente a aula do Dia 1</h2>
                <p>Escolha como prefere fazer hoje. No e-⁠book, as duas versões ficam lado a lado.</p>
              </div>
              <div className="lp-seletor">
                <label htmlFor="v-tapete">No tapete</label>
                <label htmlFor="v-cadeira">Na cadeira</label>
              </div>
            </div>
            <div className="lp-faixa" role="img" aria-label="Divisão dos 10 minutos: 1 para respirar, 2, 3 e 3 para os movimentos e 1 para relaxar">
              <span className="lp-calma" style={{ flexGrow: 1 }}>1</span>
              {AULA.map((m) => <span key={m.nome} style={{ flexGrow: m.min }}>{m.min} min</span>)}
              <span className="lp-calma" style={{ flexGrow: 1 }}>1</span>
            </div>
            <p className="lp-passo-calmo"><strong>Comece com 1 minuto de respiração.</strong> Respire naturalmente e relaxe os ombros.</p>
            <div className="lp-movimentos">
              {AULA.map((m) => (
                <article key={m.nome}>
                  <h3>{m.nome}</h3>
                  <p className="lp-dose">{m.dose}</p>
                  <Versao tipo="tapete" m={m} />
                  <Versao tipo="cadeira" m={m} />
                  <p className="lp-cuidado">{m.cuidado}</p>
                </article>
              ))}
            </div>
            <p className="lp-passo-calmo"><strong>Termine com 1 minuto de relaxamento.</strong> Solte os braços e observe como se sente. Pare antes disso se sentir dor, tontura ou mal-estar.</p>
            <div className="lp-ponte">
              <p>Essa foi a primeira. O e-⁠book tem mais 20 aulas como ela.</p>
              <a className="lp-botao" href="#planos">{COMPRAR}</a>
            </div>
          </div>
        </section>

        <section className="lp-secao lp-jornada" aria-labelledby="dias-titulo">
          <div className="lp-caixa">
            <h2 id="dias-titulo">Um tema por dia, durante três semanas</h2>
            {SEMANAS.map((s, i) => (
              <div className="lp-semana" key={s.nome}>
                <h3><span>Semana {i + 1}</span> {s.nome}</h3>
                <ol start={i * 7 + 1}>
                  {s.dias.map((d, j) => {
                    const n = i * 7 + j;
                    return <li key={n} style={{ "--sol": `${n * 5}%` } as CSSProperties}><b>{n + 1}</b><span>{d}</span></li>;
                  })}
                </ol>
              </div>
            ))}
          </div>
        </section>

        <section className="lp-secao" aria-labelledby="situacoes-titulo">
          <div className="lp-caixa lp-situacoes">
            <h2 id="situacoes-titulo">Feito para caber na sua vida como ela é</h2>
            <dl>{SITUACOES.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
          </div>
        </section>

        <section className="lp-secao lp-paginas" aria-labelledby="paginas-titulo">
          <div className="lp-caixa"><h2 id="paginas-titulo">Algumas das 52 páginas</h2></div>
          <div className="lp-trilho" tabIndex={0} role="group" aria-label="Páginas do e-⁠book">
            {PAGINAS.map((p) => (
              <figure key={p.img}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/ebook/${p.img}.webp`} width={760} height={p.h} loading="lazy" decoding="async" alt={p.alt} />
                <figcaption>{p.legenda}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="lp-secao lp-oferta" id="planos" aria-labelledby="oferta-titulo">
          <div className="lp-caixa">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="lp-capa" src="/ebook/capa.webp" width={640} height={905} loading="lazy" decoding="async" alt="Capa do e-⁠book Desafio Quality Yoga" />
            <div>
              <h2 id="oferta-titulo">Comece pelo Dia 1 ainda hoje</h2>
              <ul>
                <li>21 aulas ilustradas de 10 minutos</li>
                <li>Versão na cadeira em todos os movimentos</li>
                <li>Mapa dos 21 dias, pausas para anotar e certificado</li>
                <li>Guia de segurança para ler antes de começar</li>
              </ul>
              <p className="lp-preco"><s>R$&nbsp;54,90</s> <strong>R$&nbsp;27,90</strong></p>
              <a className="lp-botao lp-botao-largo" href="#planos" data-plan="essencial">{COMPRAR}</a>
              <p className="lp-pagamento">Pague uma vez, por Pix ou cartão. O link do PDF chega no seu e-⁠mail.</p>
              <p className="lp-garantia"><strong>7 dias de garantia.</strong> Se não for para você, é só pedir e devolvemos 100% do valor.</p>
            </div>
          </div>
        </section>

        <section className="lp-secao" aria-labelledby="duvidas-titulo">
          <div className="lp-caixa lp-duvidas">
            <h2 id="duvidas-titulo">Dúvidas antes de comprar</h2>
            <div>{DUVIDAS.map(([q, r], i) => <details key={q} open={i === 0}><summary>{q}</summary><p>{r}</p></details>)}</div>
          </div>
        </section>
      </main>

      <footer className="lp-rodape">
        <div className="lp-caixa">
          <p className="lp-marca">Quality Yoga</p>
          <p>Este material é educativo e não substitui orientação médica ou de profissional de educação física. Converse com seu médico antes de iniciar qualquer atividade física. Os resultados variam de pessoa para pessoa.</p>
          <p>© 2026 Quality Yoga</p>
        </div>
      </footer>
    </div>
  );
}
