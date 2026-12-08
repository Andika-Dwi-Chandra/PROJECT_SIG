export const DRIVE_ROOT_FOLDER_URL =
  'https://drive.google.com/drive/folders/1xsCNtDqAAdPWYk2ulEEQEk9Evympm_60?usp=drive_link';

export function getDriveFolderUrl(folderId) {
  return `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`;
}

export function getDriveThumbnailUrl(fileId, width = 640) {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${width}`;
}

export function getDriveViewUrl(fileId) {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view?usp=drivesdk`;
}

// Urutan titik 1–30 dipetakan langsung ke FID 0–29 pada titik_pengamatan.geojson (pointNumber = FID + 1).
// Catatan dari folder Drive sumber: Tempat7 dan Tempat27 tidak tersedia di folder Drive.
const RAW_DRIVE_POINTS = {
  1: {
    folderName: 'Tempat1',
    folderId: '1qiIUAZPO0l5Jb7WTkbs1FUROEj-g1oEg',
    files: [
      { id: '1orA9EeoZdxbe0YlWjORPfsHgwouweqdt', name: 'b9aec592-ce77-42fb-930c-ae024f21eb9b.jpg' },
      { id: '1ikrhzsre-Yj4paOC3VgeciyZj62o-Gw9', name: 'cb4e42f3-b79f-4761-b75a-be2c899919ca.jpg' },
      { id: '1S55p4Av7NE_QL10m26eJ5c0cQzGKYtW0', name: 'f5c6d6be-328f-4cd6-9bdf-0bb54f7dba36.jpg' },
    ],
  },
  2: {
    folderName: 'Tempat2',
    folderId: '1IozTKps5Y5vX-YVAkO-stqCPv3GiGjj6',
    files: [
      { id: '1KB06mjRZ66NGs8d7wRJ1g0x-4ptfJiwG', name: '3db599bf-3fdb-41e3-8e0c-303d2e97346d.jpg' },
      { id: '1I9cJUztr_RFxOYRfKywT8VM4eVuGdL2Z', name: '947aff07-baeb-4762-8bab-3a1ca4ee71da.jpg' },
      { id: '1LAXXmxy8SlsLQxF9LueuKCXFKcDS6XqE', name: 'c2f6c739-be4e-4378-b21a-4c79c27218c0.jpg' },
    ],
  },
  3: {
    folderName: 'Tempat3',
    folderId: '1FWEtIIWmClQyhz3e3RYVpB0MrzK6xUIA',
    files: [
      { id: '1i30RO_yYw1-vjX1L-h8p4915wVAD3keM', name: '66163afd-93ef-4cfd-8ee5-973fc36182d6.jpg' },
      { id: '19g_W5yY52fcIz9gyx25oqQM6qFrph6wz', name: '7b78fba7-0f14-4702-9abd-071f0dc9419b.jpg' },
      { id: '1ERnvL3VVx96wCzZRbORhWKYZJ3OBz5um', name: 'c4c82546-c39e-4687-ba2b-7c3685f1f9fd.jpg' },
    ],
  },
  4: {
    folderName: 'Tempat4',
    folderId: '1qSVgoDBKxNlXKfvS7ZVUy4Fys4Ilgs9k',
    files: [
      { id: '1foAhUhahZUJMI20b5qFGYjwqM2IHfeVO', name: '1ee6d0e3-4908-408b-a60c-412c6e16f0b8.jpg' },
      { id: '1dLodQ7jSHhSM0d460s6KRIjBNfH8POqf', name: '88720068-802c-4a82-904b-87103cdd8827.jpg' },
      { id: '1xgVJT-ryValj2fc--LDCB8JAkus1xS5H', name: 'f893dfb7-74e7-48ca-a175-efadd853549d.jpg' },
    ],
  },
  5: {
    folderName: 'Tempat5',
    folderId: '1kv9F_NyqZwty8rwPErk8DgcgtnL-jrmv',
    files: [
      { id: '17i9yXYlrUv4EdLNRTnPmQGPc50D0tUyF', name: '343667a2-54f8-49d6-abb8-5ba963b3e30a.jpg' },
      { id: '1eXpTGTEH-MqEtG_txDqNtA090JvNPibT', name: '892bb24d-cf4d-4f84-9645-6c6abe894573.jpg' },
      { id: '1RwPPX2I6Jx7WM5YnbvGxl1tAzkh8RKci', name: '93c06ed3-63e4-4d6d-9179-34ead8384cac.jpg' },
    ],
  },
  6: {
    folderName: 'Tempat6',
    folderId: '14VLMB7c99u_1Zm5YyyPg_bdgnBAFX6IZ',
    files: [
      { id: '1c3iIVANVwlCLQtnsc94QagEdiJExf5Gm', name: '3d26da76-69a7-456c-849e-384f5a077fe8.jpg' },
      { id: '17p13r_JaIyzDaIbKeidkZUNJdTUlaMIZ', name: '946c01b2-dcec-4a98-9332-e65f29a4a49b.jpg' },
      { id: '1B0BuQ6RXsXA_yzd7wwZtWrHNVlx7-KnB', name: 'fabf7a01-de75-488e-ba49-8fd5a1f1fc0d.jpg' },
    ],
  },
  7: {
    folderName: 'Tempat7',
    folderId: null,
    missingInDrive: true,
    files: [],
  },
  8: {
    folderName: 'Tempat8',
    folderId: '1G1BRUWCgpRAwaTUF5DTQUi54XIR40gZ-',
    files: [
      { id: '1jFAiJFCPJ5VlL3gYWzvgZZ4JKNoBQ7Bn', name: '34cddfba-11fa-4cff-938c-970d3ed10816.jpg' },
      { id: '1LhbQeaQvnG2HjlKEMp9Hn6JMLlIztjK4', name: 'b2419c5b-7a4e-4d79-a07e-b6f40864de0b.jpg' },
      { id: '1Vtf115t_LEoWtpOX3xBEuZI0sbm0hQKv', name: 'ba666710-c142-4bd5-9bd2-6edd9b202174.jpg' },
    ],
  },
  9: {
    folderName: 'Tempat9',
    folderId: '1Tlr0LRgi0cA1-_ixgfaPo28OihLfWBCv',
    files: [
      { id: '1ixnskkA0gkmhGuX-vlv5QcpwXvsGSMtp', name: '14fe4c7f-785f-4561-86c2-7b1f63ca033d.jpg' },
      { id: '1yIVbHzDHOp-Li7pyY5RCqMSJAPew5T5X', name: '32cfe0f4-d49a-4e57-a555-f3b777b36010.jpg' },
      { id: '1aY5MLfj6gYG5_g1u1zQjnaMo5eekmvmt', name: 'a3daf571-c909-4324-ba22-b046c5d9fcd2.jpg' },
    ],
  },
  10: {
    folderName: 'Tempat10',
    folderId: '1u_he_BZQ3tVbOEnMBRFhRxb5ZuWXyxzT',
    files: [
      { id: '1_AOJ29q9V1uIXkL3NJGfzn3lIDsUUiNr', name: '758e684d-8ee2-43db-ac98-8c119e2a8b51.jpg' },
      { id: '1qtQWSxVfiHxfMWSV6EH2hAmSH-B5MeJs', name: 'dad681bc-60ea-4896-a76d-f72d9f1be4ae.jpg' },
      { id: '1ftpzQ54arELlPnoX0PSSzqxCMfbVHcOd', name: 'f5b864da-df99-46c2-9c76-3db58f411202.jpg' },
    ],
  },
  11: {
    folderName: 'Tempat11',
    folderId: '1NWLfQsUv8tUPg2jcSMbxZ1vBpR3f9yB3',
    files: [
      { id: '147XUry_bIQpetpMrl5x534Z8rtzKScqQ', name: '06894944-0cb1-42dc-a2bd-a0223f60538b.jpg' },
      { id: '1ULB-jcoBg-uHVXYxQEp8CVpf-glJqL87', name: '2714d190-93bf-4272-bedc-f989912e3efa.jpg' },
      { id: '1tw937iBULave0-UngI9m68edYDgmpP7y', name: 'e7da636c-3a2d-4c0e-9d84-042729f732fc.jpg' },
    ],
  },
  12: {
    folderName: 'Tempat12',
    folderId: '19kqxJ6jPzQKKqICvueeJmjTz0JN4U8l5',
    files: [
      { id: '1aV42Y_jsk5CZwxRj2ctoEjIWCjd7R-WN', name: '02ac8222-cbce-4538-8229-644b0ebaef3c.jpg' },
      { id: '1e7-zd_9Yns7Bm0we5YnQC-d9TkHU-gbc', name: '040f0574-9aee-4f99-aef3-15bbb783bd4b.jpg' },
      { id: '1CyV1u69Mf8m4vpG7nvRF073XVOl9cot0', name: '511daff4-6cac-46cb-9d4b-80d06d058d7c.jpg' },
    ],
  },
  13: {
    folderName: 'Tempat13',
    folderId: '1WDdcBv5asTnA34AXHvSoE0YVTGVQweBB',
    files: [
      { id: '1YsgzbCNjCTRxvYoFsNGt8Rw6ytLPmbVX', name: '36544a03-3297-4e31-b617-350db7a14a2a.jpg' },
      { id: '1UgiyP7vN9Ig4Sulj_kHTG-c8vOT5L6lH', name: '7736e2b7-9398-4df7-ba37-ae6e8a99b24c.jpg' },
      { id: '1MnGZLftlLgtsmnRNDPVCs4R94ELW398F', name: 'ed97b521-b4c6-4cbb-9d9d-802ced61d3ef.jpg' },
    ],
  },
  14: {
    folderName: 'Tempat14',
    folderId: '1EKkMlXjr-OuaR1khqu27uwe1UpXM9kTe',
    files: [
      { id: '1iQl5minyN4IRAr51Atw83o4pbXtVmOUP', name: '14cc7bec-8759-4ea2-ba36-f967007e8a38.jpg' },
      { id: '1F77c1bugRDrNFhc8UsvwcUydzfQl6lXi', name: 'b752a99e-bbec-4966-8afe-eea76a42cba0.jpg' },
      { id: '1_8QgxZHVPlcSD0TsOlBOqJOUUuBNkvnY', name: 'f9c55858-c67c-46d9-9520-0b9a5a3968db.jpg' },
    ],
  },
  15: {
    folderName: 'Tempat15',
    folderId: '1_v3nfmS9_pEOqXYsN3g8jvps7kF9YrmB',
    files: [
      { id: '1Zh7_K7tEuRYQ7oTlm2CpOgrK90zMDyxT', name: '6dc24719-dcde-4bd0-9feb-44aff80770e8.jpg' },
      { id: '1zpciWzcAJbWveIk4sh1grXN5W8p70TGA', name: '8c1447a9-97d2-4bfb-867b-79780c9952a3.jpg' },
      { id: '1ocsR2859Da-SkCVfrwo2UcgRx-cKMNzV', name: 'dd8e7805-8bcc-4da8-8ce1-045686f5b122.jpg' },
    ],
  },
  16: {
    folderName: 'Tempat16',
    folderId: '1tskAgqL8Cq7llPRK1QTF_MFLOMA15QeE',
    files: [
      { id: '1eAOZhrSM8w2ZGRRs_Y9p410ocy7XGIlz', name: '78c30442-b15e-4800-806f-d709e5328867.jpg' },
      { id: '1ZX-kLCHoh5TOXroiSh7M3QUMXrnVYzvQ', name: 'd67b39a2-f734-4bec-88e5-b17301236f59.jpg' },
      { id: '1m3qWAb_hYNY-Gikb-5mBAckZim7buEGQ', name: 'f74248a5-67bd-40ca-a401-adf97204755a.jpg' },
    ],
  },
  17: {
    folderName: 'Tempat17',
    folderId: '1os6ivPQWuZft4proPwEdpz60wnvkT8Gc',
    files: [
      { id: '1udUGIRb0bUpHFG5-tWld8fmO_MC-6tnV', name: '06cb94e8-c14f-487f-92ca-dbbbcb1bf2a1.jpg' },
      { id: '14QkyTfU7oZmW0_KMv5uKkIAwDHTJNumx', name: 'a4ecd612-5254-46fd-a5f6-ad7b72385af8.jpg' },
      { id: '1gtzwSfsYi_gD9_jGHu3fWydfoiEoXWgo', name: 'e68f9491-93b0-49c8-a7c8-de7e7c5913f0.jpg' },
    ],
  },
  18: {
    folderName: 'Tempat18',
    folderId: '10Ubq_NNdvrueZd-5eUthJeyrWBLtjPep',
    files: [
      { id: '1asYNDQpRIwF3VQmvgyWJ3S5iSK_NkRZH', name: '06a33bae-559d-407d-8431-4836b2c26bee.jpg' },
      { id: '19RgxXHEH9txQetlL6EigIGI3O3aKnF2_', name: '26adf20f-01bb-45f1-bcb6-ca492f6e2786.jpg' },
      { id: '1_DpCY7O1PNuHGmKo-At58BMnzqFeIzb6', name: '827d43da-c06c-4b63-a30b-5166b0370627.jpg' },
    ],
  },
  19: {
    folderName: 'Tempat19',
    folderId: '1QUejk8vm6tsTqC2qZ9OBj1c5UfUzS3Xm',
    files: [
      { id: '1Rdk-lB1JL6ipEDZ8_ZjORnAV84Gu1aIn', name: 'a31e1edd-a9c4-4d5d-bfab-eadf232df472.jpg' },
      { id: '1Avb-DnQ0ejU5GvOfidk3TACCsaepOQUm', name: 'b4c6c66f-ad7f-43ed-9ba7-e79b7524e902.jpg' },
      { id: '1t8M2Jb629bZVDJicky_4JEYpTu1kFik2', name: 'e955a05f-dec0-47c6-b49a-576c10d8de02.jpg' },
    ],
  },
  20: {
    folderName: 'Tempat20',
    folderId: '1eT9UE2ZPz31QYeUlYMC_YQ3oFdKqdtLg',
    files: [
      { id: '1JcFm4s2J2PFhIlPJD8YStF0Yqx27ud3c', name: '75ecb7e4-20ba-43ea-bb3c-94b4c23572ea.jpg' },
      { id: '1wqLvBqHFrJN7uyYWgXJrPL1Rpgk0HuMd', name: 'f277749d-205a-4c67-a57c-174d5593ccd5.jpg' },
      { id: '15B0ANGGLHLYT2ZuijYdxlbk_7oSWK9v6', name: 'fb9b0dce-5e5c-43fd-a38b-54394cc38108.jpg' },
    ],
  },
  21: {
    folderName: 'Tempat21',
    folderId: '1bB5Epq0v8Fo1Z2utYk4GzcC7-rlBaMP6',
    files: [
      { id: '1U1bfSzwksqxGq39Q0lDR_wrt1WsVqp53', name: '50607b4d-f39b-4c1e-badc-c2d9142b402e.jpg' },
      { id: '146GjV9x-nEuLS6SxZ-5W0NrdA6nqcshl', name: '829ff7c0-8cc9-4dbb-bfb9-dff7791d88c7.jpg' },
      { id: '1MN-sZGW2ScUv4rqUXZvuE1mHQBSY_e17', name: '960a42a9-e2cf-440f-82f1-834f9163e83d.jpg' },
    ],
  },
  22: {
    folderName: 'Tempat22',
    folderId: '1ynfy-eCZfaNMw0wge90o4fgFpiuU42jR',
    files: [
      { id: '1ZG-qvT4pQHKJIUV4Tor4UBmOo1aAJ978', name: '308374b6-d852-4171-b9e1-6deef58c5033.jpg' },
      { id: '1i7A8_JFhUGETKYL-e3oIfvy3nv-7cBTu', name: '48b0a49f-e8f2-4842-9849-3eee36f4cb09.jpg' },
      { id: '1fNWa2kYcAuxKdeXaSut0KkK-H7DSp4VL', name: 'a486d373-c66d-4576-a91d-8c0527bf93a1.jpg' },
    ],
  },
  23: {
    folderName: 'Tempat23',
    folderId: '1Wzvup9HSDy8uQ1_ivXjX5v_k0XbPckLP',
    files: [
      { id: '1q1EHRz-Y0MFzeNlCaXSBwRfnQlxVTjCk', name: '9836d66e-c615-4465-a0f4-5d5a2605e324.jpg' },
      { id: '1m6quR-RXmQp9eOwHbt6zZ43jmflX-7za', name: 'c405d675-fbea-46c8-83ee-7fad2f624d4a.jpg' },
      { id: '1-eSnxO8bNkFKqp_Z1qW6mTzqVzNJYRIH', name: 'e0351a4c-4d3e-4b0b-9f80-8b201416f0f5.jpg' },
    ],
  },
  24: {
    folderName: 'Tempat24',
    folderId: '1tpyRHLoCVGkOEBguJE2TpuEjOyfXQUkX',
    files: [
      { id: '10hzN7rNtjs8skhFYeXQ15ilJRZalfjcp', name: '3b5b499b-38d8-4ff7-99fe-aa14045f54c4.jpg' },
      { id: '1QuUETPQmjEkD0FCcOX3SjhxSQ6EJLezQ', name: 'd65b792c-c90e-4098-8bce-19a2d4453ca7.jpg' },
    ],
  },
  25: {
    folderName: 'Tempat25',
    folderId: '1WthD5yJ9bCcJt9poY2mn3dM6J7tg0UDj',
    files: [
      { id: '1X5mEgNE9xsWATkTaNRkXN2NVzIg_dVR5', name: '09dec00e-7a1d-45c7-b040-d63a3bb7938e.jpg' },
      { id: '16qZ4FZ7Q-3Pd51fYf6gOKGQV3YB0P3A9', name: 'cbee300f-1615-4c56-ac3d-3b31ba92c1b6.jpg' },
    ],
  },
  26: {
    folderName: 'Tempat26',
    folderId: '1dByxCniQzep9RQXWN6AWeF_exvRUhc26',
    files: [
      { id: '1p9bWvjP7M9I-8JRwmnatryOLN91DH7O0', name: '041694f8-36bd-4d11-8657-92c43a43f0a1.jpg' },
      { id: '12PyI0xtX-T45cDn1ca-W9n-Pkt3nl80w', name: '885007e2-4670-442b-8aa8-cf480a935c4f.jpg' },
    ],
  },
  27: {
    folderName: 'Tempat27',
    folderId: null,
    missingInDrive: true,
    files: [],
  },
  28: {
    folderName: 'Tempat28',
    folderId: null,
    files: [{ id: '1MrFK-QY2EZP2wZ9DcVBCszAZVeOcAyfa', name: 'Tempat28.jpg' }],
  },
  29: {
    folderName: 'Tempat29',
    folderId: null,
    files: [{ id: '19zKGyVsJ-lioIl1QYlwX82WW_RQmFbdp', name: 'Tempat29.jpg' }],
  },
  30: {
    folderName: 'Tempat30',
    folderId: null,
    files: [{ id: '1iL5MKslsh3pXHBcN7tm4QwWaLwrKI5lw', name: 'Tempat30.jpg' }],
  },
};

export function getPointPhotoData(props) {
  const fid = props?.FID != null ? Number(props.FID) : NaN;
  const pointNumber = Number.isFinite(fid) ? fid + 1 : null;
  const customUrl = props?.foto_url || props?.photo_url || null;

  if (customUrl) {
    return {
      pointNumber,
      folderName: pointNumber ? `Titik ${pointNumber}` : 'Dokumentasi',
      folderUrl: DRIVE_ROOT_FOLDER_URL,
      missingInDrive: false,
      photos: [
        {
          id: null,
          name: `${props?.Title || 'Dokumentasi Lapangan'}`,
          miniUrl: customUrl,
          previewUrl: customUrl,
          fullUrl: customUrl,
          viewUrl: customUrl,
        },
      ],
    };
  }

  const entry = pointNumber != null ? RAW_DRIVE_POINTS[pointNumber] : null;
  if (!entry) {
    return {
      pointNumber,
      folderName: pointNumber ? `Tempat${pointNumber}` : 'Dokumentasi',
      folderUrl: DRIVE_ROOT_FOLDER_URL,
      missingInDrive: true,
      photos: [],
    };
  }

  return {
    pointNumber,
    folderName: entry.folderName,
    folderUrl: entry.folderId ? getDriveFolderUrl(entry.folderId) : DRIVE_ROOT_FOLDER_URL,
    missingInDrive: Boolean(entry.missingInDrive),
    photos: entry.files.map((file) => ({
      id: file.id,
      name: file.name,
      miniUrl: getDriveThumbnailUrl(file.id, 240),
      previewUrl: getDriveThumbnailUrl(file.id, 640),
      fullUrl: getDriveThumbnailUrl(file.id, 1280),
      viewUrl: getDriveViewUrl(file.id),
    })),
  };
}
