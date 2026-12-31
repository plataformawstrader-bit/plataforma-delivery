"""Inicialização da aplicação FastAPI."""
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.ws import ws_manager
from app.database.init_db import init_db
from app.modules.adm.auth_router import router as auth_router
from app.modules.adm.router import router as adm_router
from app.modules.cardapio.router import router as cardapio_router
from app.modules.entregador.router import router as entregador_router
from app.modules.pagamentos.router import router as pagamentos_router
from app.modules.pedidos.router import router as pedidos_router
from app.modules.producao.router import router as producao_router
from app.modules.whatsapp.router import router as whatsapp_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Inicializa banco de dados e seeds na subida da aplicação."""
    await init_db()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    debug=settings.DEBUG,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Rotas por módulo (cada um independente)
app.include_router(auth_router, prefix="/api/v1/auth", tags=["Autenticação"])
app.include_router(adm_router, prefix="/api/v1/adm", tags=["ADM — Proprietário"])
app.include_router(pedidos_router, prefix="/api/v1/pedidos", tags=["PEDIDOS — Funcionários"])
app.include_router(producao_router, prefix="/api/v1/producao", tags=["PRODUÇÃO — Cozinha"])
app.include_router(entregador_router, prefix="/api/v1/entregador", tags=["ENTREGADOR"])
app.include_router(cardapio_router, prefix="/api/v1/cardapio", tags=["Cardápio"])
app.include_router(pagamentos_router, prefix="/api/v1/pagamentos", tags=["Pagamentos"])
app.include_router(whatsapp_router, prefix="/api/v1/whatsapp", tags=["WhatsApp"])


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    """Canal WebSocket para atualizações em tempo real de pedidos e produção."""
    await ws_manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)


@app.get("/health")
def health_check():
    """Endpoint de saúde do sistema."""
    return {"status": "ok", "app": settings.APP_NAME, "version": settings.APP_VERSION}


@app.get("/")
def root():
    return {
        "message": "Plataforma de Delivery — Sistema modular",
        "modulos": [
            "ADM — Proprietário",
            "PEDIDOS — Funcionários",
            "PRODUÇÃO — Cozinha",
            "ENTREGADOR",
            "Cardápio",
            "Pagamentos",
            "WhatsApp",
        ],
    }
