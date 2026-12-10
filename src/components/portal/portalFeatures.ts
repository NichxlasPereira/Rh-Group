import { AuthFeature } from "../AuthLayout";
import { IconFile, IconLaptop, IconLock } from "../icons";

/** O que o portal oferece, no painel da marca das telas de entrada. */
export const PORTAL_FEATURES: AuthFeature[] = [
  { title: "Nota fiscal", text: "PDF e XML da nota do mês, direto para o financeiro conferir.", icon: IconFile },
  { title: "Chamado de T.I.", text: "Problema no computador ou num acesso? A T.I. recebe na hora.", icon: IconLaptop },
  { title: "Só você vê", text: "Cada colaborador acessa apenas os próprios envios.", icon: IconLock },
];
