/**
 * Reference catalogue. React Admin's own strings come from `ra-language-french`; these are the
 * back-office's. `en.ts` is typed against this file, so a key missing in English does not compile.
 */
export const fr = {
  ra: {
    auth: { username: 'E-mail' },
  },
  resources: {
    'animal-species': {
      name: 'Animal |||| Animaux',
      fields: {
        scientificName: 'Nom scientifique',
        commonNames: {
          fr: 'Nom commun (français)',
          en: 'Nom commun (anglais)',
        },
        animalGroup: 'Groupe',
        temperament: 'Tempérament',
        minTemperatureC: 'Température min. (°C)',
        maxTemperatureC: 'Température max. (°C)',
        minPh: 'pH min.',
        maxPh: 'pH max.',
        adultSizeCm: 'Taille adulte (cm)',
        minTankVolumeL: 'Volume minimal du bac (L)',
        image: 'Photo',
        wikidataId: 'Wikidata',
        upload: 'Nouvelle photo',
        imageCredit: {
          author: 'Auteur de la photo',
          license: 'Licence',
          sourceUrl: 'Source (URL)',
        },
      },
    },
    'plant-species': {
      name: 'Plante |||| Plantes',
      fields: {
        scientificName: 'Nom scientifique',
        commonNames: {
          fr: 'Nom commun (français)',
          en: 'Nom commun (anglais)',
        },
        lightRequirement: 'Besoin en lumière',
        growthRate: 'Croissance',
        co2Required: 'CO₂ nécessaire',
        placement: 'Placement',
        minTemperatureC: 'Température min. (°C)',
        maxTemperatureC: 'Température max. (°C)',
        minPh: 'pH min.',
        maxPh: 'pH max.',
        image: 'Photo',
        wikidataId: 'Wikidata',
        upload: 'Nouvelle photo',
        imageCredit: {
          author: 'Auteur de la photo',
          license: 'Licence',
          sourceUrl: 'Source (URL)',
        },
      },
    },
  },
  pethouse: {
    title: 'Pethouse · Administration',
    enums: {
      animalGroup: {
        FISH: 'Poisson',
        INVERTEBRATE: 'Invertébré',
        REPTILE: 'Reptile',
        AMPHIBIAN: 'Amphibien',
        ARTHROPOD: 'Arthropode',
      },
      temperament: {
        PEACEFUL: 'Paisible',
        SEMI_AGGRESSIVE: 'Semi-agressif',
        AGGRESSIVE: 'Agressif',
      },
      lightRequirement: {
        LOW: 'Faible',
        MEDIUM: 'Moyen',
        HIGH: 'Fort',
      },
      growthRate: {
        SLOW: 'Lente',
        MEDIUM: 'Moyenne',
        FAST: 'Rapide',
      },
      placement: {
        FOREGROUND: 'Premier plan',
        MIDGROUND: 'Plan intermédiaire',
        BACKGROUND: 'Arrière-plan',
        FLOATING: 'Flottante',
        EPIPHYTE: 'Épiphyte',
      },
    },
    sections: {
      identity: 'Identité',
      traits: 'Caractéristiques',
      image: 'Photo',
      wikidata: 'Wikidata',
    },
    filters: { search: 'Rechercher' },
    image: {
      none: 'Aucune photo',
      credit: '© %{author} · %{license}',
      replace_hint: 'JPEG, PNG ou WebP, 15 Mo maximum. Indiquez l’auteur et la licence : la plupart des photos en exigent la mention.',
      remove: 'Retirer la photo',
      removed: 'Photo retirée',
      too_large: 'La photo dépasse 15 Mo',
      upload_failed: 'L’envoi de la photo a échoué',
    },
    wikidata: {
      import: 'Importer depuis Wikidata',
      complete: 'Compléter depuis Wikidata',
      complete_hint: 'Lie cette fiche à Wikidata et ajoute les noms et la photo qui lui manquent, sans rien écraser.',
      search: 'Nom scientifique ou commun',
      search_hint: 'Au moins 2 caractères, en français ou en anglais',
      searching: 'Recherche…',
      no_results: 'Aucun taxon trouvé',
      already_animal: 'Déjà dans les animaux',
      already_plant: 'Déjà dans les plantes',
      open: 'Ouvrir',
      choose: 'Choisir',
      group: 'Groupe de l’animal',
      confirm_import: 'Importer',
      confirm_complete: 'Lier et compléter',
      imported: '%{name} importé',
      completed: 'Fiche complétée depuis Wikidata',
      linked: 'Lié à %{id}',
      not_linked: 'Non lié',
      view: 'Voir sur Wikidata',
    },
    auth: {
      signed_out: 'Session terminée, reconnectez-vous',
      invalid: 'E-mail ou mot de passe incorrect',
      not_admin: 'Ce compte n’a pas accès à l’administration',
    },
    errors: {
      unreachable: 'Le serveur est injoignable, réessayez',
      validation: 'Données refusées : %{detail}',
      conflict: 'Conflit : %{detail}',
      not_found: 'Introuvable',
      forbidden: 'Accès refusé',
      wikidata_unreachable: 'Wikidata est injoignable pour le moment, réessayez plus tard',
      unexpected: 'Erreur inattendue (%{status})',
    },
  },
};

export type Messages = typeof fr;
