// Pakistan ke tamam education boards ki directory.
// `supported` server pe adapter maujood hone se decide hota hai (server.js dekhein).
// resultUrl = board ka official result-check page (fallback link).

const BOARDS = [
  // ---------- Federal ----------
  {
    id: 'fbise',
    name: 'Federal Board (FBISE), Islamabad',
    province: 'Federal',
    website: 'https://www.fbise.edu.pk/',
    resultUrl: 'https://result.fbise.edu.pk/',
    sms: 'Type FB (space) your roll number and send it to 5050',
  },

  // ---------- Khyber Pakhtunkhwa ----------
  {
    id: 'bisep',
    name: 'BISE Peshawar',
    province: 'Khyber Pakhtunkhwa',
    website: 'https://www.bisep.edu.pk/',
    resultUrl: 'https://cloud.bisep.edu.pk/',
  },
  {
    id: 'bisemdn',
    name: 'BISE Mardan',
    province: 'Khyber Pakhtunkhwa',
    website: 'https://www.bisemdn.edu.pk/',
    resultUrl: 'https://result.bisemdn.edu.pk/',
  },
  {
    id: 'bisekt',
    name: 'BISE Kohat',
    province: 'Khyber Pakhtunkhwa',
    website: 'https://bisekt.edu.pk/',
    resultUrl: 'https://bisekt.edu.pk/current_result/',
    note: 'This board shows a captcha — type the code from the image below.',
  },
  {
    id: 'biseswat',
    name: 'BISE Swat',
    province: 'Khyber Pakhtunkhwa',
    website: 'https://bisess.edu.pk/',
    resultUrl: 'https://bisess.edu.pk/site/home/results-section',
  },
  {
    id: 'biseat',
    name: 'BISE Abbottabad',
    province: 'Khyber Pakhtunkhwa',
    website: 'https://www.biseatd.edu.pk/',
    resultUrl: 'https://www.biseatd.edu.pk/all_results.php',
  },
  {
    id: 'bisebannu',
    name: 'BISE Bannu',
    province: 'Khyber Pakhtunkhwa',
    website: 'https://biseb.edu.pk/',
    resultUrl: 'https://biseb.edu.pk/results.php',
    note: 'This board shows a captcha — type the code from the image below.',
  },
  {
    id: 'bisedik',
    name: 'BISE D.I. Khan',
    province: 'Khyber Pakhtunkhwa',
    website: 'https://bisedik.edu.pk/',
    resultUrl: 'https://bisedik.edu.pk/results/current_result',
  },
  {
    id: 'bisemalakand',
    name: 'BISE Malakand',
    province: 'Khyber Pakhtunkhwa',
    website: 'https://bisemalakand.edu.pk/',
    resultUrl: 'https://bisemalakand.edu.pk/results/latest-annual',
  },

  // ---------- Punjab ----------
  {
    id: 'biselahore',
    name: 'BISE Lahore',
    province: 'Punjab',
    website: 'https://www.biselahore.com/',
    resultUrl: 'https://result.biselahore.com/',
    note: 'This board shows a captcha — type the code from the image below.',
    sms: 'Send your roll number to 800291',
  },
  {
    id: 'biserwp',
    name: 'BISE Rawalpindi',
    province: 'Punjab',
    website: 'https://www.biserawalpindi.edu.pk/',
    resultUrl: 'https://results.biserawalpindi.edu.pk/',
    sms: 'Send your roll number to 800296',
  },
  {
    id: 'bisegrw',
    name: 'BISE Gujranwala',
    province: 'Punjab',
    website: 'https://www.bisegrw.edu.pk/',
    resultUrl: 'https://result.bisegrw.edu.pk/',
    sms: 'Send your roll number to 800299',
  },
  {
    id: 'bisefsd',
    name: 'BISE Faisalabad',
    province: 'Punjab',
    website: 'https://bisefsd.edu.pk/',
    resultUrl: 'https://result.bisefsd.edu.pk/',
    sms: 'Send your roll number to 800240',
  },
  {
    id: 'bisemultan',
    name: 'BISE Multan',
    province: 'Punjab',
    website: 'https://www.bisemultan.edu.pk/',
    resultUrl: 'https://results.bisemultan.edu.pk/archive',
    sms: 'Send your roll number to 800293',
  },
  {
    id: 'bisesargodha',
    name: 'BISE Sargodha',
    province: 'Punjab',
    website: 'https://www.bisesargodha.edu.pk/',
    resultUrl: 'https://results.bisesargodha.edu.pk/',
    sms: 'Send your roll number to 800290',
    note: 'This board asks for the B-Form number as well, so check it on their own page only.',
  },
  {
    id: 'bisebwp',
    name: 'BISE Bahawalpur',
    province: 'Punjab',
    website: 'https://www.bisebwp.edu.pk/',
    resultUrl: 'https://www.bisebwp.edu.pk/',
    sms: 'Send your roll number to 800298',
  },
  {
    id: 'bisedgkhan',
    name: 'BISE D.G. Khan',
    province: 'Punjab',
    website: 'https://bisedgkhan.edu.pk/',
    resultUrl: 'https://bisedgkhan.edu.pk/',
    sms: 'Send your roll number to 800295',
  },
  {
    id: 'bisesahiwal',
    name: 'BISE Sahiwal',
    province: 'Punjab',
    website: 'https://www.bisesahiwal.edu.pk/',
    resultUrl: 'https://bisesahiwal.edu.pk/allresult/',
    sms: 'Send your roll number to 800292',
  },

  // ---------- Sindh ----------
  {
    id: 'bsek',
    name: 'BSE Karachi (Matric)',
    province: 'Sindh',
    website: 'https://www.bsek.edu.pk/',
    resultUrl: 'https://www.bsek.edu.pk/',
  },
  {
    id: 'biek',
    name: 'BIE Karachi (Inter)',
    province: 'Sindh',
    website: 'https://biek.edu.pk/',
    resultUrl: 'https://biek.edu.pk/',
  },
  {
    id: 'bisehyd',
    name: 'BISE Hyderabad',
    province: 'Sindh',
    website: 'http://biseh.edu.pk/',
    resultUrl: 'http://biseh.edu.pk/result.php',
  },
  {
    id: 'bisesukkur',
    name: 'BISE Sukkur',
    province: 'Sindh',
    website: 'https://bisesuksindh.edu.pk/',
    resultUrl: 'https://bisesuksindh.edu.pk/',
  },
  {
    id: 'biselarkana',
    name: 'BISE Larkana',
    province: 'Sindh',
    website: 'https://www.biselrk.edu.pk/',
    resultUrl: 'https://results.biselrk.edu.pk/',
  },
  {
    // Never link bisemirpurkhas.com: that domain now belongs to a gambling site.
    id: 'bisemirpurkhas',
    name: 'BISE Mirpurkhas',
    province: 'Sindh',
    website: 'https://www.bisemirpurkhas.edu.pk/',
    resultUrl: 'https://www.bisemirpurkhas.edu.pk/',
  },

  // ---------- Balochistan ----------
  {
    id: 'bbiseqta',
    name: 'BBISE Quetta',
    province: 'Balochistan',
    website: 'https://www.bbiseqta.edu.pk/',
    resultUrl: 'https://bbise.edu.pk/Result',
  },

  // ---------- AJK / GB ----------
  {
    id: 'ajkbise',
    name: 'BISE AJK (Mirpur)',
    province: 'Azad Jammu & Kashmir',
    website: 'https://www.ajkbise.net/',
    resultUrl: 'https://ajkbise.net/results.php',
  },
  {
    id: 'kiugb',
    name: 'BISE Gilgit-Baltistan',
    province: 'Gilgit-Baltistan',
    website: 'https://www.gbbise.edu.pk/',
    resultUrl: 'https://www.gbbise.edu.pk/',
  },
];

module.exports = { BOARDS };
