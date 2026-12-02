import type { RuntimeLanguage } from '@miniextensions/sdk';
import type { ConfirmationOptions } from './confirmation.js';

// The published Form Login copy, kept local to the starter dialog.
const copy: Record<RuntimeLanguage, (value: string) => ConfirmationOptions> = {
    en: (value) => ({
        title: `${value} doesn't exist. Would you like to create a new record?`,
        message:
            'Please make sure that you have entered the correct value. If you’ve made a mistake, go back to correct it. Otherwise, you can create a new record now.',
        confirmLabel: 'Create',
        cancelLabel: 'Back',
    }),
    es: (value) => ({
        title: `${value} no existe. ¿Quieres crear un nuevo registro?`,
        message:
            'Asegúrate de haber introducido el valor correcto. Si te has equivocado, vuelve atrás para corregirlo. De lo contrario, puedes crear un nuevo registro ahora.',
        confirmLabel: 'Crear',
        cancelLabel: 'Atrás',
    }),
    fr: (value) => ({
        title: `${value} n’existe pas. Souhaitez-vous créer un nouvel enregistrement ?`,
        message:
            'Assurez-vous d’avoir saisi la bonne valeur. Si vous avez fait une erreur, revenez en arrière pour la corriger. Sinon, vous pouvez créer un nouvel enregistrement maintenant.',
        confirmLabel: 'Créer',
        cancelLabel: 'Retour',
    }),
    vi: (value) => ({
        title: `${value} không tồn tại. Bạn có muốn tạo bản ghi mới không?`,
        message:
            'Vui lòng đảm bảo bạn đã nhập đúng giá trị. Nếu nhập nhầm, hãy quay lại để sửa. Nếu không, bạn có thể tạo bản ghi mới ngay bây giờ.',
        confirmLabel: 'Tạo',
        cancelLabel: 'Trở lại',
    }),
    nl: (value) => ({
        title: `${value} bestaat niet. Wil je een nieuw record maken?`,
        message:
            'Controleer of je de juiste waarde hebt ingevoerd. Als je een fout hebt gemaakt, ga dan terug om die te corrigeren. Anders kun je nu een nieuw record maken.',
        confirmLabel: 'Aanmaken',
        cancelLabel: 'Terug',
    }),
    de: (value) => ({
        title: `${value} ist nicht vorhanden. Möchten Sie einen neuen Datensatz erstellen?`,
        message:
            'Bitte vergewissern Sie sich, dass Sie den richtigen Wert eingegeben haben. Wenn Sie einen Fehler gemacht haben, gehen Sie zurück, um ihn zu korrigieren. Andernfalls können Sie jetzt einen neuen Datensatz erstellen.',
        confirmLabel: 'Erstellen',
        cancelLabel: 'Zurück',
    }),
    ja: (value) => ({
        title: `${value} は存在しません。新しいレコードを作成しますか？`,
        message:
            '正しい値が入力されていることを確認してください。間違いがある場合は、戻って修正してください。問題がなければ、新しいレコードを作成できます。',
        confirmLabel: '作成',
        cancelLabel: '戻る',
    }),
    ko: (value) => ({
        title: `${value} 항목이 없습니다. 새 레코드를 만드시겠습니까?`,
        message:
            '올바른 값을 입력했는지 확인해 주세요. 잘못 입력했다면 뒤로 돌아가 수정하세요. 입력한 값이 맞다면 지금 새 레코드를 만들 수 있습니다.',
        confirmLabel: '만들기',
        cancelLabel: '뒤로',
    }),
    pt: (value) => ({
        title: `${value} não existe. Deseja criar um novo registro?`,
        message:
            'Verifique se você inseriu o valor correto. Se cometeu um erro, volte para corrigi-lo. Caso contrário, você pode criar um novo registro agora.',
        confirmLabel: 'Criar',
        cancelLabel: 'Voltar',
    }),
    cs: (value) => ({
        title: `${value} neexistuje. Chcete vytvořit nový záznam?`,
        message:
            'Ujistěte se, že jste zadali správnou hodnotu. Pokud jste udělali chybu, vraťte se a opravte ji. Jinak můžete nyní vytvořit nový záznam.',
        confirmLabel: 'Vytvořit',
        cancelLabel: 'Zpět',
    }),
    he: (value) => ({
        title: `${value} לא קיים. האם ברצונך ליצור רשומה חדשה?`,
        message:
            'יש לוודא שהזנת את הערך הנכון. אם נפלה טעות, יש לחזור ולתקן אותה. אחרת, ניתן ליצור רשומה חדשה עכשיו.',
        confirmLabel: 'צור',
        cancelLabel: 'חזור',
    }),
    it: (value) => ({
        title: `${value} non esiste. Vuoi creare un nuovo record?`,
        message:
            'Assicurati di aver inserito il valore corretto. Se hai commesso un errore, torna indietro per correggerlo. Altrimenti, puoi creare subito un nuovo record.',
        confirmLabel: 'Crea',
        cancelLabel: 'Indietro',
    }),
    ka: (value) => ({
        title: `${value} არ არსებობს. გსურთ ახალი ჩანაწერის შექმნა?`,
        message:
            'დარწმუნდით, რომ სწორი მნიშვნელობა შეიყვანეთ. თუ შეცდომა დაუშვით, დაბრუნდით მის შესასწორებლად. წინააღმდეგ შემთხვევაში, ახალი ჩანაწერის შექმნა ახლავე შეგიძლიათ.',
        confirmLabel: 'შექმნა',
        cancelLabel: 'უკან',
    }),
    'zh-Hans': (value) => ({
        title: `${value} 不存在。是否要创建新记录？`,
        message:
            '请确保输入的值正确。如果输入有误，请返回进行更正。否则，您可以立即创建一条新记录。',
        confirmLabel: '创建',
        cancelLabel: '返回',
    }),
    ca: (value) => ({
        title: `${value} no existeix. Voleu crear un registre nou?`,
        message:
            'Assegureu-vos que heu introduït el valor correcte. Si us heu equivocat, torneu enrere per corregir-lo. En cas contrari, podeu crear un registre nou ara.',
        confirmLabel: 'Crea',
        cancelLabel: 'Enrere',
    }),
};

export const missingLoginRecordCopy = (
    language: RuntimeLanguage,
    value: string
): ConfirmationOptions =>
    (Object.hasOwn(copy, language) ? copy[language] : copy.en)(value);
