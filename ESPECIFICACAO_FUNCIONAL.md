# 📋 ESPECIFICAÇÃO FUNCIONAL - Plataforma de Delivery

## Visão Geral
Sistema de gestão operacional para estabelecimentos de alimentação (restaurantes, lanchonetes, pizzarias). O sistema centraliza pedidos, controle de cozinha/balcão, entregas, finanças e relatórios em uma única plataforma, permitindo que o estabelecimento mantenha sua estrutura atual de pagamentos e cardápio.

---

## 1. Arquitetura e Interfaces

### 1.1 Quatro Interfaces Operacionais

#### 1.1.1 ADM — Proprietário
- **Responsabilidade**: Controle geral, financeiro, faturamento, caixa, relatórios, funcionários, produtos, entregadores e acompanhamento de todas as operações.
- **Acesso**: Dashboard principal com vendas do dia, fluxo de caixa, relatórios gerenciais, gestão de usuários.

#### 1.1.2 PEDIDOS — Balcão/Atendimento
- **Responsabilidade**: Recebe solicitações, confirma pedidos, controle de mesas, preparo e expedição.
- **Acesso**: Funcionários operacionais. Sem acesso ao faturamento consolidado ou fluxo de caixa.

#### 1.1.3 PRODUÇÃO — Cozinha
- **Responsabilidade**: Visualiza pedidos confirmados, organiza a preparação e informa quando cada pedido está pronto.
- **Interface**: Três colunas (Aguardando, Em preparo, Pronto). Quando cozinha pressiona "PEDIDO PRONTO", sistema atualiza automaticamente as telas do balcão e do ADM.

#### 1.1.4 ENTREGADOR
- **Responsabilidade**: Recebe chamadas, consulta o destino, confirma retirada e entrega e compartilha localização durante o serviço.
- **Aplicativo**: Simples e enxuto. Uma entrega por vez obrigatória.

---

## 2. Entrada e Origem dos Pedidos

### 2.1 Três Modalidades de Cardápio

#### 2.1.1 Modalidade A — Aproveitar Cardápio Existente (WhatsApp Business)
- Utiliza catálogo do WhatsApp Business.
- Cliente visualiza produtos e conversa com a loja pelo WhatsApp.
- **Limitação**: Não se transforma automaticamente em pedidos estruturados. Necessita integração via API do WhatsApp Business ou registro pelo funcionário.

#### 2.1.2 Modalidade B — Cardápio Digital Externo Integrado
- Quando o fornecedor disponibilizar API ou webhooks compatíveis, o sistema recebe:
  - Produtos e preços
  - Adicionais e observações
  - Identificação do cliente
  - Itens do carrinho
  - Pedidos realizados
  - Informações de pagamento
- Estabelecimento mantém cardápio atual sem administrar dois catálogos.

#### 2.1.3 Modalidade C — Nosso Próprio Cardápio Digital
- Sistema oferece e administra o cardápio completo.
- Funcionalidades do proprietário:
  - Cadastrar produtos, alterar preços, adicionar fotografias
  - Criar categorias, adicionais, combos
  - Marcar produtos indisponíveis
  - Configurar horários, taxa de entrega, promoções
- Link compartilhável no WhatsApp, Instagram, redes sociais e QR Code.

### 2.2 Origens dos Pedidos ( Todas vão para o mesmo Painel PEDIDOS )
- WhatsApp
- Cardápio digital (próprio ou externo integrado)
- Balcão (atendimento presencial)
- Funcionário registra pedido feito por telefone

---

## 3. Fluxo de Pedidos

### 3.1 Etapas Operacionais

```
CLIENTE
  ├── WhatsApp, cardápio digital ou balcão
  
PAINEL PEDIDOS
  └── Aguardando aprovação
  
FUNCIONÁRIO
  └── Confere e aceita a solicitação
  
INTERFACE PRODUÇÃO (COZINHA)
  └── Pedido entra na fila da cozinha
  
PEDIDO PRONTO
  └── Produção avisa automaticamente o balcão e o ADM
  
EXPEDIÇÃO (ENTREGADOR)
  └── Retirada no balcão ou entregador busca no estabelecimento
  
PEDIDO CONCLUÍDO
  └── Entrega finalizada, registro de horário e comprovação
```

### 3.2 Situações do Pedido

| Código | Situação |
|--------|----------|
| 01 | Novo pedido (Aguardando confirmação) |
| 02 | Confirmado (Pedido aceito pela loja) |
| 03 | Em preparo (Cozinha preparando) |
| 04 | Pronto (Aguardando retirada ou entrega) |
| 05 | Concluído (Pedido finalizado) |

---

## 4. Controle de Entregadores

### 4.1 Regras Operacionais

#### 4.1.1 Uma Entrega por Vez (Regra Obrigatória)
- O entregador não poderá iniciar uma nova entrega enquanto não finalizar a entrega atual.
- O entregador deve registrar a confirmação de entrega no aplicativo.
- A trava será aplicada também no servidor, não apenas na interface do entregador.
- Se houver problema na entrega (cliente ausente, endereço incorreto), a entrega fica pendente de resolução e o entregador não recebe outra chamada até que a situação seja tratada.

#### 4.1.2 Status do Entregador
- Ficar disponível / online ou offline
- Receber chamada
- Aceitar entrega
- Visualizar endereço
- Confirmar retirada
- Navegar até o cliente
- Confirmar entrega (registro obrigatório de horário e situação)

#### 4.1.3 Acompanhamento
- O proprietário e o painel PEDIDOS têm acesso à situação operacional das entregas:
  - Onde está o entregador
  - Qual entrega está realizando
  - Endereço de destino
  - Horário de saída
  - Tempo decorrido
  - Situação da entrega

---

## 5. Pagamento e Financeiro

### 5.1 Modalidades de Pagamento

#### 5.1.1 Pix
- Chave ou QR Code da loja
- Confirmação automática do pagamento
- Sistema distingue venda registrada, pagamento recebido e dinheiro efetivamente disponível

#### 5.1.2 Cartão (Pré-pago ou na Entrega)
- **Cartão antecipado**: Cliente paga pelo link de pagamento (quando disponível)
- **Cartão na entrega**: Estabelecimento envia máquina com o entregador
  - Cliente escolhe cartão na entrega
  - Funcionário identifica modalidade no pedido
  - Entregador recebe informação de que precisa levar a máquina
  - Entregador realiza a cobrança no destino
  - Funcionário/sistema registra a confirmação

#### 5.1.3 Pagamento na Entrega (Dinheiro)
- Estabelecimento envia máquina com o entregador via motoboy
- Cliente paga ao recebimento

### 5.2 Integração com Máquinas Existentes

Três possibilidades:

1. **Máquina de cartão existente**: Integração via API do fabricante ou adquirente. Máquinas Smart POS permitem integração direta; outras exigem solução específica.

2. **Conta bancária do estabelecimento**: O sistema pode receber pagamentos na conta da loja, desde que o provedor de pagamento ofereça essa integração.

3. **Pix integrado**: Sistema gera cobrança Pix com QR Code ou código copia e cola, recebe confirmação automática do pagamento.

### 5.3 Fluxo Financeiro

```
CLIENTE escolhe Pix ou cartão
Sistema identifica meio de pagamento
PROVEDOR/MÁQUINA da loja processa transação
Sistema recebe notificação de pagamento (autenticada)
PEDIDO atualizado para pago
FUNCIONÁRIO visualiza que pagamento foi aprovado
PROPRIETÁRIO acompanha recebimento e taxas no ADM
```

**Regra importante**: O sistema não presume que pagamento registrado = dinheiro recebido. Necessita confirmação autenticada do intermediador.

### 5.4 Painéis Financeiros (Somente ADM — Proprietário)

- **Dashboard principal**: Vendas do dia, pedidos, mesas ocupadas, entregas em andamento
- **Fluxo de caixa**:
  - Total de vendas
  - Vendas em dinheiro
  - Vendas via Pix
  - Vendas no cartão
  - Vendas por mesas
  - Vendas por delivery
  - Entradas e saídas
  - Despesas operacionais
  - Sangrias e reforços de caixa
  - Abertura e fechamento de caixa
  - Histórico de movimentações
  - Resultado diário, semanal e mensal

- **Relatórios gerenciais**:
  - Produtos mais vendidos
  - Horários de maior movimento
  - Faturamento por período
  - Ticket médio
  - Vendas por canal
  - Cancelamentos e estornos
  - Histórico de clientes
  - Desempenho de estabelecimentos e entregadores (tempo médio, cancelamentos, entregas concluídas, avaliações)

### 5.5 Permissões Financeiras

| Informação | Proprietário | Funcionário |
|------------|--------------|-------------|
| Valor individual do pedido | Sim | Sim |
| Forma de pagamento | Sim | Sim |
| Pagamento aprovado ou pendente | Sim | Sim |
| Total vendido no dia | Sim | Não |
| Total recebido em Pix | Sim | Não |
| Total recebido em cartão | Sim | Não |
| Despesas da empresa | Sim | Não |
| Saldo do caixa | Sim | Não |
| Relatórios financeiros | Sim | Não |

---

## 6. Controle de Mesas (Não incluida na primeira versão)

> *Nota: Sistema terá um único registro central de vendas, mas identificará a origem de cada operação.*

### 6.1 Origens de Pedido

| Origem | Painel PEDIDOS ADM | Financeiro |
|--------|-------------------|------------|
| WhatsApp | ✓ | ✓ |
| Cardápio digital | ✓ | ✓ |
| Mesa 01 | ✓ | ✓ |
| Mesa 02 | ✓ | ✓ |
| Balcão | ✓ | ✓ |
| Entrega | ✓ | ✓ |

---

## 7. Sistema de Pedidos — Painel PEDIDOS

### 7.1 Módulos

#### 7.1.1 Central de Pedidos
- Todos os pedidos aparecem em uma única tela, independentemente da origem:
  - WhatsApp e link do cardápio
  - Pedidos realizados diretamente no estabelecimento
  - Pedidos das mesas
  - Pedidos registrados manualmente pelo funcionário

#### 7.1.2 Situações do Pedido
- 01: Novo pedido (Aguardando confirmação)
- 02: Confirmado (Pedido aceito pela loja)
- 03: Em preparo (Cozinha preparando)
- 04: Pronto (Aguardando retirada ou entrega)
- 05: Concluído (Pedido finalizado)

#### 7.1.3 Controle de Preparo
- Novo pedido → Aguardando confirmação
- Confirmado → Pedido aceito pela loja
- Em preparo → Cozinha preparando
- Pronto → Aguardando retirada ou entrega
- Concluído → Pedido finalizado

#### 7.1.4 Controle das Mesas (futuro)
- Cadastro e identificação das mesas
- Mesa livre, ocupada ou aguardando fechamento
- Lançamento de produtos na comanda
- Inclusão de novos itens na mesma comanda
- Transferência de mesa
- Fechamento e envio para pagamento

---

## 8. Painel ADM — Proprietário

### 8.1 Módulos

#### 8.1.1 Dashboard Principal
Ao entrar, o proprietário verá:
- Vendas do dia: R$ 0,00 (valor ilustrativo)
- Pedidos: 0 (Hoje)
- Mesas ocupadas: 0 (Em atendimento)
- Entregas em andamento: 0

#### 8.1.2 Fluxo de Caixa
Controle financeiro de verdade, não apenas soma de pedidos:
- Total de vendas
- Vendas em dinheiro
- Vendas via Pix
- Vendas no cartão
- Vendas por mesas
- Vendas por delivery
- Entradas e saídas
- Despesas operacionais
- Sangrias e reforços de caixa
- Abertura e fechamento de caixa
- Histórico de movimentações
- Resultado diário, semanal e mensal

#### 8.1.3 Relatórios Gerenciais
- Produtos mais vendidos
- Horários de maior movimento
- Faturamento por período
- Ticket médio
- Vendas por canal
- Cancelamentos e estornos
- Histórico de clientes
- Desempenho de estabelecimentos e entregadores (tempo médio, cancelamentos, entregas concluídas, avaliações)

#### 8.1.4 Gestão de Funcionários
- Criar usuários
- Definir permissões
- Bloquear acessos
- Consultar ações realizadas
- Identificar quem registrou, alterou ou cancelou pedidos

**Regra de segurança**: Controle de permissões aplicado também no backend, não apenas escondendo botões na tela.

#### 8.1.5 Acompanhamento de Entregadores
- Onde está o entregador
- Qual entrega está realizando
- Endereço de destino
- Horário de saída
- Tempo decorrido
- Situação da entrega

---

## 9. Tecnologia e Requisitos

### 9.1 Stack Sugerida

| Componente | Tecnologia |
|------------|------------|
| Frontend | React |
| Backend | Python + FastAPI |
| Banco de dados | PostgreSQL |
| Atualização de pedidos | WebSocket |
| Mapas | Google Maps ou alternativa |
| Pagamentos | API de intermediador (Mercado Pago, PagBank) |
| WhatsApp | WhatsApp Business Platform |
| Hospedagem | Servidor em nuvem |
| Segurança | Login, permissões e auditoria |

### 9.2 Requisitos de Banco de Dados

- Banco de dados único, com separação rigorosa entre os dados operacionais e financeiros
- Backup automático
- Registro de alterações
- Proteção contra pedidos duplicados

---

## 10. fluxo de Pagamento Detalhado

### 10.1 Fluxo Pix

```
Cliente escolhe Pix
Sistema gera cobrança Pix com QR Code ou código copia e cola
Provedor processa transação
Sistema recebe notificação automática de pagamento
Pedido atualizado para "pago"
Funcionário visualiza que pagamento foi aprovado
Proprietário acompanha recebimento e taxas no ADM
```

### 10.2 Fluxo Cartão na Entrega

```
Cliente escolhe "Cartão na entrega"
Funcionário identifica modalidade no pedido
Entregador recebe informação de que precisa levar a máquina
Entregador realiza a cobrança no destino
Funcionário ou sistema registra a confirmação
Pedido é finalizado
```

### 10.3 Fluxo Cartão Antecipado

```
Cliente escolhe cartão (link de pagamento)
Sistema processa transação pelo intermediador
Pedido atualizado para "pago"
Funcionário visualiza aprovação
```

---

## 11. Regras de Negócio Consolidadas

### 11.1 Pagamento

| Recurso | Regra Definida |
|---------|----------------|
| Pagamento Pix | Chave ou QR Code |
| Cartão na entrega | Máquina enviada com entregador |

### 11.2 Entregador

| Recurso | Regra Definida |
|---------|----------------|
| Uma entrega por vez | Regra obrigatória no núcleo do sistema |
| Finalização | Confirmação obrigatória antes de nova chamada |
| Ocorrências | Entregador informa problema (cliente ausente, endereço incorreto), entrega fica pendente |

### 11.3 Cardápio

| Modalidade | Descrição |
|------------|-----------|
| Cardápio próprio | Sistema oferece e administra |
| Cardápio externo integrado | Quando houver API/webhooks compatíveis |
| Cardápio externo por link | Aproveita endereço existente, pedidos registrados no painel por integração ou funcionário |

### 11.4 Pedidos

| Recurso | Definição |
|---------|-----------|
| Duas origens iniciais | WhatsApp e cardápio digital |
| Centralização | Todos os pedidos vão para o mesmo Painel PEDIDOS |
| Processo | Aguardando aprovação → Funcionário aceita → Produção (cozinha) → Pronto → Entrega → Concluído |

### 11.5 Interfaces

| Interface | Responsabilidade |
|-----------|------------------|
| ADM — Proprietário | Controle geral, financeiro, faturamento, caixa, relatórios, funcionários, produtos, entregadores |
| PEDIDOS — Balcão/Atendimento | Recebe solicitações, confirma pedidos, controle de mesas, preparo, expedição |
| PRODUÇÃO — Cozinha | Visualiza pedidos confirmados, organiza preparação, avisa quando pronto |
| ENTREGADOR | Recebe chamadas, consulta destino, confirma retirada e entrega, compartilha localização |

---

## 12. Próximos Passos para Desenvolvimento

1. **Definir módulos e funções** (concluído nesta especificação)
2. **Desenhar telas dos dois painéis** (ADM e PEDIDOS)
3. **Definir banco de dados** (esquema PostgreSQL)
4. **Construir login e permissões**
5. **Construir cadastro de produtos e cardápio**
6. **Construir pedidos e controle de mesas**
7. **Construir caixa e financeiro**
8. **Integrar WhatsApp e pagamentos**
9. **Integrar entregadores e GPS**
10. **Testar todos os fluxos na prática**

### 12.1 Recomendação de Ordem
Não começar pelo aplicativo do cliente nem pela integração de pagamentos. Primeiro fazer o núcleo de gestão funcionar corretamente.

### 12.2 Princípio Orientador
Sistema flexível que se adapta à estrutura que o estabelecimento já possui, sem perder o controle centralizado das vendas e entregas. O estabelecimento pode continuar utilizando seu banco, conta e máquina de cartão atuais.

---

## 13. Considerações Finais

Esta especificação funcional representa o acordo sobre:
- Quatro interfaces operacionais (ADM, PEDIDOS, PRODUÇÃO, ENTREGADOR)
- Duas origens de pedido iniciais (WhatsApp, cardápio digital)
- Uma entrega por vez (regra obrigatória)
- Três modalidades de cardápio (próprio, externo integrado, externo por link)
- Integração com estrutura financeira existente do estabelecimento
- Controle de permissões separado entre proprietário e funcionário

O sistema deve ser entregue como uma plataforma única, com um único banco de dados central, permitindo que o estabelecimento mantenha sua identidade comercial enquanto ganha operação centralizada e controle gerencial.