import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { 
  getFirestore, 
  doc, 
  setDoc, 
  getDoc 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// --- COLE SUAS CREDENCIAIS REAIS DO FIREBASE AQUI ---
const firebaseConfig = {
    apiKey: "AIzaSyDDDKdavmHUH0yXLw4beRPrwAju4-esd2Y",
    authDomain: "gestao-mapas-de-sala.firebaseapp.com",
    projectId: "gestao-mapas-de-sala",
    storageBucket: "gestao-mapas-de-sala.firebasestorage.app",
    messagingSenderId: "47601303212",
    appId: "1:47601303212:web:752455ac8fbd9f53522909"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

document.addEventListener('DOMContentLoaded', () => {
  // Elementos da Interface
  const loginScreen = document.getElementById('login-screen');
  const appScreen = document.getElementById('app-screen');
  const btnGoogleLogin = document.getElementById('btn-google-login');
  const btnLogout = document.getElementById('btn-logout');
  const userEmailDisplay = document.getElementById('user-email');
  const loginError = document.getElementById('login-error');

  const turmaSelect = document.getElementById('turma-select');
  const btnLoadTurma = document.getElementById('btn-load-turma');
  const btnPrintMapa = document.getElementById('btn-print-mapa');
  const btnSaveMapa = document.getElementById('btn-save-mapa');
  const printHeader = document.getElementById('print-header'); 
  
  const cadTurmaInput = document.getElementById('cad-turma-input');
  const cadNomesTextarea = document.getElementById('cad-nomes-textarea');
  const btnCadastrarTurma = document.getElementById('btn-cadastrar-turma');
  const cadStatus = document.getElementById('cad-status');

  const studentsPool = document.getElementById('students-pool');
  const seatingGrid = document.getElementById('seating-grid');
  const btnShuffle = document.getElementById('btn-shuffle');
  const btnResetMapa = document.getElementById('btn-reset-mapa');

  const doorIndicator = document.getElementById('door-indicator');
  const deskIndicator = document.getElementById('teacher-desk-indicator');
  const blackboard = document.getElementById('blackboard-btn');

  // Inputs das Legendas
  const legendInputs = [
    document.getElementById('legenda-cor-1'),
    document.getElementById('legenda-cor-2'),
    document.getElementById('legenda-cor-3'),
    document.getElementById('legenda-cor-4'),
    document.getElementById('legenda-cor-5'),
    document.getElementById('legenda-cor-6')
  ];

  let currentUser = null;
  let currentTurma = null;

  // Função para encurtar nomes muito grandes
  function formatarNomeCurto(nomeCompleto) {
    const partes = nomeCompleto.trim().split(/\s+/);
    if (partes.length <= 2) return nomeCompleto;
    return `${partes[0]} ${partes[partes.length - 1]}`;
  }

  // Ordena os alunos no painel esquerdo em Ordem Alfabética
  function ordenarPool() {
    const cards = Array.from(studentsPool.querySelectorAll('.student-card'));
    cards.sort((a, b) => a.dataset.nome.localeCompare(b.dataset.nome));
    studentsPool.innerHTML = '';
    cards.forEach(card => studentsPool.appendChild(card));
  }

  // --- LOGIN E AUTENTICAÇÃO ---
  btnGoogleLogin.addEventListener('click', async () => {
    try {
      loginError.textContent = '';
      const result = await signInWithPopup(auth, provider);
      if (!result.user.email.endsWith('@escola.pr.gov.br')) {
        await signOut(auth);
        loginError.textContent = 'Acesso permitido apenas para e-mails @escola.pr.gov.br';
      }
    } catch (err) {
      loginError.textContent = 'Erro ao realizar login: ' + err.message;
    }
  });

  btnLogout.addEventListener('click', () => signOut(auth));

  onAuthStateChanged(auth, async (user) => {
    if (user && user.email.endsWith('@escola.pr.gov.br')) {
      currentUser = user;
      userEmailDisplay.textContent = user.email;
      loginScreen.classList.add('hidden');
      appScreen.classList.remove('hidden');
      buildGrid();
      await carregarListaDeTurmas();
    } else {
      currentUser = null;
      loginScreen.classList.remove('hidden');
      appScreen.classList.add('hidden');
    }
  });

  // --- MONTAGEM DA GRADE DE CARTEIRAS ---
  function buildGrid() {
    seatingGrid.innerHTML = ''; // Esvazia toda a grade (resolve bug do clone de carteiras)
    for (let i = 1; i <= 42; i++) {
      const desk = document.createElement('div');
      desk.className = 'desk-slot';
      desk.dataset.deskId = `slot-${i}`;
      desk.innerHTML = `<span class="watermark-label">🪑 Carteira Vazia</span>`;
      
      desk.addEventListener('dragover', e => e.preventDefault());
      desk.addEventListener('drop', handleDropOnDesk);
      seatingGrid.appendChild(desk);
    }
  }

  // --- INVERSÃO PORTA/MESA ---
  if (blackboard) {
    blackboard.title = 'Clique para alternar o lado da porta e da mesa';
    blackboard.addEventListener('click', () => {
      const parent = blackboard.parentElement;
      if (doorIndicator && deskIndicator && parent) {
        if (parent.firstElementChild === doorIndicator) {
          parent.insertBefore(deskIndicator, parent.firstElementChild);
          parent.appendChild(doorIndicator);
        } else {
          parent.insertBefore(doorIndicator, parent.firstElementChild);
          parent.appendChild(deskIndicator);
        }
      }
    });
  }

  // --- IMPRESSÃO ---
  if (btnPrintMapa) {
    btnPrintMapa.addEventListener('click', () => {
      window.print();
    });
  }

  // --- BUSCA DAS TURMAS E PREENCHIMENTO DO SELECT ---
  async function carregarListaDeTurmas() {
    if (!currentUser) return;
    try {
      const docRef = doc(db, 'professores', currentUser.uid);
      const docSnap = await getDoc(docRef);
      turmaSelect.innerHTML = '';
      
      if (docSnap.exists() && docSnap.data().turmas) {
        const turmas = docSnap.data().turmas;
        const nomesTurmas = Object.keys(turmas).sort(); // Ordena as turmas no select
        
        if (nomesTurmas.length === 0) {
          turmaSelect.innerHTML = '<option value="">Nenhuma turma cadastrada</option>';
          return;
        }

        nomesTurmas.forEach(nome => {
          const opt = document.createElement('option');
          opt.value = nome;
          opt.textContent = `Turma ${nome}`;
          turmaSelect.appendChild(opt);
        });

        turmaSelect.value = nomesTurmas[0];
        carregarTurmaSelecionada();

      } else {
        turmaSelect.innerHTML = '<option value="">Nenhuma turma cadastrada</option>';
      }
    } catch (err) {
      console.error('Erro ao buscar turmas:', err);
    }
  }

  turmaSelect.addEventListener('change', carregarTurmaSelecionada);
  btnLoadTurma.addEventListener('click', carregarTurmaSelecionada);

  async function carregarTurmaSelecionada() {
    const turmaNome = turmaSelect.value;
    if (!turmaNome) return;
    currentTurma = turmaNome;

    if (printHeader) {
      const dataHoje = new Date().toLocaleDateString('pt-BR');
      printHeader.innerHTML = `
        <h2>Mapa de Sala de Aula - Turma: ${turmaNome}</h2>
        <p>Data: ${dataHoje}</p>
      `;
    }

    try {
      const docRef = doc(db, 'professores', currentUser.uid);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists() && docSnap.data().turmas[turmaNome]) {
        const dadosTurma = docSnap.data().turmas[turmaNome];
        renderizarAlunosEMapa(dadosTurma.alunos, dadosTurma.mapa || {}, dadosTurma.legendas || {});
      }
    } catch (err) {
      alert('Erro ao carregar turma: ' + err.message);
    }
  }

  // --- CADASTRO/EDIÇÃO DE TURMAS ---
  btnCadastrarTurma.addEventListener('click', async () => {
    const nomeTurma = cadTurmaInput.value.trim().toUpperCase();
    const textoNomes = cadNomesTextarea.value.trim();

    if (!nomeTurma || !textoNomes) {
      cadStatus.textContent = '⚠️ Preencha o nome e a lista de alunos.';
      cadStatus.style.color = 'red';
      return;
    }

    const listaAlunos = textoNomes
      .split('\n')
      .map(n => n.trim())
      .filter(n => n.length > 0)
      .map(n => formatarNomeCurto(n));
    
    try {
      const docRef = doc(db, 'professores', currentUser.uid);
      const docSnap = await getDoc(docRef);
      let dadosAtuais = docSnap.exists() ? docSnap.data() : { turmas: {} };
      if (!dadosAtuais.turmas) dadosAtuais.turmas = {};

      dadosAtuais.turmas[nomeTurma] = {
        alunos: listaAlunos,
        mapa: dadosAtuais.turmas[nomeTurma]?.mapa || {}, // Preserva mapa se já existir
        legendas: dadosAtuais.turmas[nomeTurma]?.legendas || {} // Preserva legendas se já existir
      };

      await setDoc(docRef, dadosAtuais, { merge: true });
      cadStatus.textContent = `✅ Turma ${nomeTurma} salva com sucesso!`;
      cadStatus.style.color = 'green';
      cadTurmaInput.value = '';
      cadNomesTextarea.value = '';

      await carregarListaDeTurmas();
      turmaSelect.value = nomeTurma;
      carregarTurmaSelecionada();
    } catch (err) {
      cadStatus.textContent = 'Erro ao salvar: ' + err.message;
      cadStatus.style.color = 'red';
    }
  });

  // --- RENDERIZAÇÃO DOS CARTÕES DE ALUNOS ---
  function renderizarAlunosEMapa(todosAlunos, mapaSalvo, legendasSalvas) {
    buildGrid(); // Passa a vassoura antes de carregar
    studentsPool.innerHTML = '';

    // Restaura as legendas salvas
    legendInputs.forEach((input, index) => {
      const corKey = `cor-${index + 1}`;
      input.value = legendasSalvas[corKey] || `Grupo ${index + 1}`;
    });

    const alunosAlocados = Object.values(mapaSalvo).map(item => typeof item === 'string' ? item : item.nome);

    // Coloca alunos que já tem carteira
    Object.keys(mapaSalvo).forEach(deskId => {
      const slot = seatingGrid.querySelector(`[data-desk-id="${deskId}"]`);
      if (slot) {
        const item = mapaSalvo[deskId];
        const nomeAluno = typeof item === 'string' ? item : item.nome;
        const corCard = typeof item === 'object' ? item.cor : '';
        
        const card = criarCardAluno(nomeAluno, corCard);
        card.querySelector('.btn-excluir').style.display = 'flex'; // Exibe botão X
        slot.appendChild(card);
      }
    });

    // Coloca o resto no Pool
    todosAlunos.forEach(nome => {
      if (!alunosAlocados.includes(nome)) {
        const card = criarCardAluno(nome);
        studentsPool.appendChild(card);
      }
    });

    ordenarPool(); // Garante que a lista comece em ordem alfabética
  }

  function criarCardAluno(nome, cor = '') {
    const card = document.createElement('div');
    card.className = 'student-card';
    if (cor) {
      card.dataset.cor = cor;
      card.classList.add(cor); // Usa a classe do CSS
    }
    card.draggable = true;
    card.dataset.nome = nome;

    card.innerHTML = `
      <span class="card-name" title="${nome}">${nome}</span>
      <button class="color-picker-btn" title="Alternar Cor">🎨</button>
      <button class="btn-excluir" title="Remover da carteira" style="display: none;">X</button>
    `;

    // Botão de Excluir da Carteira
    const btnExcluir = card.querySelector('.btn-excluir');
    btnExcluir.addEventListener('click', (e) => {
      e.stopPropagation();
      if (confirm(`Tem certeza que deseja remover ${nome} desta carteira?`)) {
        btnExcluir.style.display = 'none';
        studentsPool.appendChild(card);
        ordenarPool();
      }
    });

    // Botão de Alterar Cor
    const colorBtn = card.querySelector('.color-picker-btn');
    colorBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const classesCores = ['', 'cor-1', 'cor-2', 'cor-3', 'cor-4', 'cor-5', 'cor-6'];
      let corAtual = card.dataset.cor || '';
      let idxAtual = classesCores.indexOf(corAtual);
      if (idxAtual === -1) idxAtual = 0;
      
      let proximaCor = classesCores[(idxAtual + 1) % classesCores.length];
      
      if (corAtual) card.classList.remove(corAtual);
      if (proximaCor) card.classList.add(proximaCor);
      card.dataset.cor = proximaCor;
    });

    card.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', nome);
      card.classList.add('dragging');
    });

    card.addEventListener('dragend', () => card.classList.remove('dragging'));

    return card;
  }

  // --- EVENTOS DE ARRASTAR E SOLTAR (DRAG AND DROP) ---
  studentsPool.addEventListener('dragover', e => e.preventDefault());
  studentsPool.addEventListener('drop', e => {
    e.preventDefault();
    const nome = e.dataTransfer.getData('text/plain');
    const cardExistente = document.querySelector(`.student-card[data-nome="${CSS.escape(nome)}"]`);
    
    if (cardExistente) {
      cardExistente.querySelector('.btn-excluir').style.display = 'none'; // Esconde o X na lista
      studentsPool.appendChild(cardExistente);
      ordenarPool();
    }
  });

  function handleDropOnDesk(e) {
    e.preventDefault();
    const deskSlot = e.currentTarget;
    if (deskSlot.querySelector('.student-card')) return; // Só permite um aluno por carteira

    const nome = e.dataTransfer.getData('text/plain');
    const cardExistente = document.querySelector(`.student-card[data-nome="${CSS.escape(nome)}"]`);
    
    if (cardExistente) {
      cardExistente.querySelector('.btn-excluir').style.display = 'flex'; // Mostra o X na carteira
      deskSlot.appendChild(cardExistente);
    }
  }

  // --- BOTÕES DO RODAPÉ (SORTEIO E RESET) ---
  btnShuffle.addEventListener('click', () => {
    const cardsNaoAlocados = Array.from(studentsPool.querySelectorAll('.student-card'));
    if (cardsNaoAlocados.length === 0) {
      alert('Não há alunos fora das carteiras para sortear!');
      return;
    }

    const carteirasVazias = Array.from(seatingGrid.querySelectorAll('.desk-slot')).filter(slot => !slot.querySelector('.student-card'));
    
    cardsNaoAlocados.sort(() => Math.random() - 0.5);
    carteirasVazias.sort(() => Math.random() - 0.5);

    const limite = Math.min(cardsNaoAlocados.length, carteirasVazias.length);
    for (let i = 0; i < limite; i++) {
      cardsNaoAlocados[i].querySelector('.btn-excluir').style.display = 'flex';
      carteirasVazias[i].appendChild(cardsNaoAlocados[i]);
    }
  });

  btnResetMapa.addEventListener('click', () => {
    const cardsNasCarteiras = Array.from(seatingGrid.querySelectorAll('.student-card'));
    cardsNasCarteiras.forEach(card => {
      card.querySelector('.btn-excluir').style.display = 'none';
      studentsPool.appendChild(card);
    });
    ordenarPool();
  });

  // --- SALVAR MAPA E LEGENDAS NO FIRESTORE ---
  btnSaveMapa.addEventListener('click', async () => {
    if (!currentTurma || !currentUser) {
      alert('Nenhuma turma selecionada!');
      return;
    }

    // Pega as legendas atuais da tela
    const legendas = {};
    legendInputs.forEach((input, index) => {
      legendas[`cor-${index + 1}`] = input.value;
    });

    // Pega as posições e cores dos alunos
    const mapa = {};
    const slots = seatingGrid.querySelectorAll('.desk-slot');
    slots.forEach(slot => {
      const card = slot.querySelector('.student-card');
      if (card) {
        mapa[slot.dataset.deskId] = {
          nome: card.dataset.nome,
          cor: card.dataset.cor || ''
        };
      }
    });

    try {
      const docRef = doc(db, 'professores', currentUser.uid);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const dados = docSnap.data();
        if (dados.turmas[currentTurma]) {
          dados.turmas[currentTurma].mapa = mapa;
          dados.turmas[currentTurma].legendas = legendas; // Adiciona as legendas ao banco
          await setDoc(docRef, dados, { merge: true });
          alert(`Mapa e Legendas da turma ${currentTurma} salvos com sucesso!`);
        }
      }
    } catch (err) {
      alert('Erro ao salvar mapa: ' + err.message);
    }
  });
});
