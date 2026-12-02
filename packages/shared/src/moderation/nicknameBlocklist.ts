/**
 * Liste des termes interdits dans les pseudos (demande de Tim, 02/12/2026).
 *
 * Pour ajouter un terme, il suffit de l'écrire dans la bonne liste, sans espace
 * (« sale arabe » s'écrit « salearabe »). Majuscules et accents sont ignorés. Le filtre
 * se charge des contournements : leet speak (« n4z1 »), lettres répétées (« fuuuck »),
 * espaces ou ponctuation au milieu (« n.a.z.i »), lettres cyrilliques ou grecques qui
 * ressemblent aux latines, caractères pleine largeur ou « mathématiques », etc.
 *
 * - BLOCKED_ANYWHERE : interdit même au milieu d'un mot (« xxconnardxx »). À réserver
 *   aux termes assez longs ou sans ambiguïté, pour éviter le problème de Scunthorpe.
 * - BLOCKED_WORDS : interdit seulement comme mot entier (« le con » oui, « Connor »
 *   ou « leçon » non). Pour les termes courts qui apparaissent dans des mots normaux.
 * - ALLOWED_WORDS : mots légitimes qui contiennent un terme de BLOCKED_ANYWHERE
 *   (« Nazim » contient « nazi »). Une occurrence couverte par un de ces mots est ignorée.
 *
 * Les tests (packages/shared/test/nicknameModeration.test.ts) listent des pseudos
 * légitimes qui doivent rester acceptés : en ajouter un quand on ajoute un terme risqué.
 */

export const BLOCKED_ANYWHERE: readonly string[] = [
  // Insultes (français)
  'connard', 'connasse', 'conasse', 'salope', 'salaud', 'encule', 'batard', 'putain',
  'filsdepute', 'fildepute', 'niquetamere', 'niquetonpere', 'niktamere', 'niktonpere',
  'tamerelapute', 'salepute', 'grossepute', 'couille', 'branleur', 'branleuse', 'branlette',
  'enfoire', 'abruti', 'debile', 'merde', 'trouduc', 'pouffiasse', 'petasse', 'grognasse',
  'cassos', 'tarlouze', 'tafiole', 'gouine', 'travelo', 'mongol', 'suceuse', 'suceur',
  // Insultes (anglais)
  'fuck', 'bitch', 'cunt', 'whore', 'slut', 'asshole', 'bastard', 'dickhead', 'faggot',
  'retarded', 'shithead', 'bullshit', 'pussy', 'wanker', 'twat',
  // Racisme, antisémitisme
  'nigger', 'nigga', 'negre', 'negresse', 'bougnoul', 'bicot', 'youpin', 'youtre',
  'chinetoque', 'bamboula', 'salearabe', 'salerabe', 'salenoir', 'salejuif', 'salerebeu',
  'salebeur', 'salenegre', 'salechinois', 'salemusulman', 'saleblanc', 'salegitan',
  'saleroumain', 'saleturc', 'saleportugais', 'salepd', 'wetback', 'raghead', 'whitepower',
  'whitepride', 'racesuperieure', 'mortauxjuifs', 'mortauxarabes', 'mortauxnoirs',
  'killjews', 'killblacks',
  // Nazisme, extrême droite
  'nazi', 'hitler', 'adolf', 'siegheil', 'gestapo', 'waffen', 'swastika', 'svastika',
  'croixgammee', 'auschwitz', 'zyklon', 'holocaust', 'shoah', 'chambreagaz', 'goebbels',
  'himmler', 'mengele', 'kukluxklan', 'thirdreich', 'troisiemereich', 'fuhrer', 'fuehrer',
  'aryenne', 'skinhead',
  // Terrorisme
  'daesh', 'daech', 'etatislamique', 'islamicstate', 'alqaida', 'alqaeda', 'jihadist',
  'djihadist', 'jihadi', 'binladen', 'benladen', 'terroriste', 'terrorist', 'attentat',
  'bombehumaine', 'breivik',
  // Violences sexuelles, pédocriminalité
  'pedophil', 'pedofil', 'pedocrim', 'pedoporn', 'pedobear', 'violeur', 'violeuse', 'violer',
  'inceste', 'incest', 'zoophil', 'necrophil', 'lolicon', 'childporn',
  // Sexuel explicite
  'porn', 'cumshot', 'sodomi', 'fellation', 'gangbang', 'bukkake', 'masturb', 'orgasm',
  'branler', 'baiseuse', 'baiseur', 'nichon', 'nibard', 'boobs', 'xvideos', 'hentai', 'penis',
  'vagin', 'clitoris', 'ejacul', 'sperme', 'blowjob', 'handjob', 'dildo', 'godemiche',
  // Violence, automutilation
  'suicidetoi', 'suicidezvous', 'killyourself', 'tuetoi', 'pendstoi',
];

export const BLOCKED_WORDS: readonly string[] = [
  // Insultes courtes (français)
  'con', 'cons', 'conne', 'connes', 'pute', 'putes', 'pd', 'pede', 'pedes', 'fdp', 'ntm', 'tg',
  'nique', 'niquer', 'nik', 'bite', 'bites', 'chatte', 'cul', 'teube', 'tepu', 'tapette',
  'fiotte', 'fiottes', 'pedale', 'pedales', 'salo', 'baise', 'suce', 'sucer', 'ptn', 'chienne',
  'catin', 'triso', 'trisos', 'gogol', 'gogols',
  // Insultes courtes (anglais)
  'fag', 'fags', 'dick', 'dicks', 'cock', 'cocks', 'shit', 'ass', 'tits', 'cum', 'stfu', 'kys',
  'retard', 'retards',
  // Racisme
  'negro', 'negros', 'nig', 'jap', 'japs', 'paki', 'pakis', 'gook', 'gooks', 'coon', 'coons',
  'spic', 'spics', 'chink', 'chinks', 'kike', 'kikes',
  // Nazisme, haine
  'ss', 'kkk', 'heil', 'nsdap', 'wpww',
  // Violences sexuelles, sexuel
  'viol', 'viols', 'rape', 'rapes', 'rapist', 'rapists', 'pedo', 'pedos', 'sex', 'sexe', 'xxx',
  'porno', 'nude', 'nudes', 'loli', 'shota',
];

export const ALLOWED_WORDS: readonly string[] = [
  'nazim', 'nazima', 'nazir', 'nazira', 'nazih', 'nazif',
  'adolfo', 'adolfa',
  'mongolie', 'mongolia', 'mongolian',
  'nigaud', 'nigaude',
  'scunthorpe', 'penistone',
  'pornic', 'pornichet',
  'pussycat',
];
