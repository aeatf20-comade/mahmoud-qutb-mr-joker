const movies = [
 { title: 'مغامرات لندن', category: 'مستوى مبتدئ' },
 { title: 'حوارات العمل', category: 'مستوى متقدم' },
 { title: 'قصص قصيرة', category: 'مستوى متوسط' },
 { title: 'الإنجليزية في المطار', category: 'مستوى مبتدئ' }
];

const render = () => {
 const container = document.getElementById('movie-container');
 container.innerHTML = movies.map(m => `
 <div class='movie-card'>
 <h3>${m.title}</h3>
 <span>${m.category}</span>
 </div>
 `).join('');
};

render();