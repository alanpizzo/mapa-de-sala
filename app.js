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
  const printHeader = document.getElementById('print-header'); // Cabeçalho de Impressão
  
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

  let currentUser = null;
  let currentTurma = null;

  // Função para encurtar nomes muito grandes
  function formatarNomeCurto(nomeCompleto) {
    const partes = nomeCompleto.trim().split(/\s+/);
    if (partes.length <= 2) return nomeCompleto;
    return `${partes[0]} ${partes[partes.length - 1]}`;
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
    seatingGrid.innerHTML = '';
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
        const nomesTurmas = Object.keys(turmas).sort();
        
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

        // CARREGA A PRIMEIRA TURMA AUTOMATICAMENTE AO ENTRAR
        turmaSelect.value = nomesTurmas[0];
        carregarTurmaSelecionada();

      } else {
        turmaSelect.innerHTML = '<option value="">Nenhuma turma cadastrada</option>';
      }
    } catch (err) {
      console.error('Erro ao buscar turmas:', err);
    }
  }

  // --- CARREGA OS ALUNOS DA TURMA SELECIONADA ---
  turmaSelect.addEventListener('change', carregarTurmaSelecionada);
  btnLoadTurma.addEventListener('click', carregarTurmaSelecionada);

  async function carregarTurmaSelecionada() {
    const turmaNome = turmaSelect.value;
    if (!turmaNome) return;
    currentTurma = turmaNome;

    // Atualiza o Cabeçalho de Impressão dinamicamente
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
        renderizarAlunosEMapa(dadosTurma.alunos, dadosTurma.mapa || {});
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
        mapa: {}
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
  function renderizarAlunosEMapa(todosAlunos, mapaSalvo) {
    buildGrid();
    studentsPool.innerHTML = '';

    const alunosAlocados = Object.values(mapaSalvo).map(item => typeof item === 'string' ? item : item.nome);

    Object.keys(mapaSalvo).forEach(deskId => {
      const slot = seatingGrid.querySelector(`[data-desk-id="${deskId}"]`);
      if (slot) {
        const item = mapaSalvo[deskId];
        const nomeAluno = typeof item === 'string' ? item : item.nome;
        const corCard = typeof item === 'object' ? item.cor : '';
        const card = criarCardAluno(nomeAluno, corCard);
        slot.appendChild(card);
      }
    });

    todosAlunos.forEach(nome => {
      if (!alunosAlocados.includes(nome)) {
        const card = criarCardAluno(nome);
        studentsPool.appendChild(card);
      }
    });
  }

  function criarCardAluno(nome, cor = '') {
    const card = document.createElement('div');
    card.className = 'student-card';
    card.draggable = true;
    card.dataset.nome = nome;
    
    if (cor) {
      card.dataset.cor = cor;
      card.style.backgroundColor = cor;
    }

    card.innerHTML = `
      <span class="card-name" title="${nome}">${nome}</span>
      <button class="color-picker-btn" title="Alternar Cor">🎨</button>
    `;

    card.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', nome);
      e.dataTransfer.setData('card-color', card.dataset.cor || '');
      card.classList.add('dragging');
    });

    card.addEventListener('dragend', () => card.classList.remove('dragging'));

    const colorBtn = card.querySelector('.color-picker-btn');
    colorBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cores = [
        '',          // Neutro
        '#d1fae5',   // Verde
        '#dbeafe',   // Azul
        '#fef3c7',   // Amarelo
        '#f3e8ff',   // Roxo
        '#ffe4e6',   // Rosa
        '#ffedd5'    // Laranja
      ];
      let corAtual = card.dataset.cor || '';
      let idxAtual = cores.indexOf(corAtual);
      let proximaCor = cores[(idxAtual + 1) % cores.length];
      
      card.dataset.cor = proximaCor;
      card.style.backgroundColor = proximaCor;
    });

    return card;
  }

  // --- EVENTOS DE ARRASTAR E SOLTAR (DRAG AND DROP) ---
  studentsPool.addEventListener('dragover', e => e.preventDefault());
  studentsPool.addEventListener('drop', e => {
    e.preventDefault();
    const nome = e.dataTransfer.getData('text/plain');
    const cor = e.dataTransfer.getData('card-color');
    const cardExistente = document.querySelector(`.student-card[data-nome="${CSS.escape(nome)}"]`);
    
    if (cardExistente) {
      if (cor) {
        cardExistente.dataset.cor = cor;
        cardExistente.style.backgroundColor = cor;
      }
      studentsPool.appendChild(cardExistente);
    } else {
      studentsPool.appendChild(criarCardAluno(nome, cor));
    }
  });

  function handleDropOnDesk(e) {
    e.preventDefault();
    const deskSlot = e.currentTarget;
    if (deskSlot.querySelector('.student-card')) return; // Só permite um aluno por carteira

    const nome = e.dataTransfer.getData('text/plain');
    const cor = e.dataTransfer.getData('card-color');
    const cardExistente = document.querySelector(`.student-card[data-nome="${CSS.escape(nome)}"]`);
    
    if (cardExistente) {
      if (cor) {
        cardExistente.dataset.cor = cor;
        cardExistente.style.backgroundColor = cor;
      }
      deskSlot.appendChild(cardExistente);
    } else {
      deskSlot.appendChild(criarCardAluno(nome, cor));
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
      carteirasVazias[i].appendChild(cardsNaoAlocados[i]);
    }
  });

  btnResetMapa.addEventListener('click', () => {
    const cardsNasCarteiras = Array.from(seatingGrid.querySelectorAll('.student-card'));
    cardsNasCarteiras.forEach(card => studentsPool.appendChild(card));
  });

  // --- SALVAR MAPA NO FIRESTORE ---
  btnSaveMapa.addEventListener('click', async () => {
    if (!currentTurma || !currentUser) {
      alert('Nenhuma turma selecionada!');
      return;
    }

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
          await setDoc(docRef, dados, { merge: true });
          alert(`Mapa da turma ${currentTurma} salvo com sucesso!`);
        }
      }
    } catch (err) {
      alert('Erro ao salvar mapa: ' + err.message);
    }
  });
});
