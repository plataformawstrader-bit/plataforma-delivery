import { useCallback, useEffect, useMemo, useState } from 'react';
import { FolderPlus, Plus, RefreshCw, Tag, ToggleLeft, ToggleRight } from 'lucide-react';
import api from '../../services/api';

function formatBRL(value) {
  const num = Number(value) || 0;
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function normalizeList(res) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.items)) return res.items;
  if (Array.isArray(res?.data)) return res.data;
  return [];
}

export default function CardapioPage() {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Formulário de nova categoria
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Formulário de novo produto
  const [showProductForm, setShowProductForm] = useState(false);
  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCatId, setProdCatId] = useState('');
  const [savingProd, setSavingProd] = useState(false);

  const [togglingId, setTogglingId] = useState(null);

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [catsRes, prodsRes] = await Promise.all([
        api.get('/cardapio/categorias'),
        api.get('/cardapio/produtos'),
      ]);
      const catList = normalizeList(catsRes);
      const prodList = normalizeList(prodsRes);
      setCategories(catList);
      setProducts(prodList);
      if (catList.length > 0 && !prodCatId) {
        setProdCatId(String(catList[0].id));
      }
    } catch (err) {
      setError(err.message || 'Erro ao carregar cardápio.');
    } finally {
      setLoading(false);
    }
  }, [prodCatId]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setSavingCat(true);
    setError('');
    try {
      const created = await api.post('/cardapio/categorias', {
        name: catName.trim(),
        description: catDesc.trim() || undefined,
      });
      setCatName('');
      setCatDesc('');
      setShowCategoryForm(false);
      await loadMenu();
      if (created?.id) {
        setProdCatId(String(created.id));
      }
    } catch (err) {
      setError(err.message || 'Erro ao criar categoria.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    if (!prodName.trim() || !prodPrice) return;
    setSavingProd(true);
    setError('');
    try {
      await api.post('/cardapio/produtos', {
        name: prodName.trim(),
        description: prodDesc.trim() || undefined,
        price: Number(prodPrice),
        category_id: prodCatId ? Number(prodCatId) : undefined,
        is_available: true,
      });
      setProdName('');
      setProdDesc('');
      setProdPrice('');
      setShowProductForm(false);
      await loadMenu();
    } catch (err) {
      setError(err.message || 'Erro ao criar produto.');
    } finally {
      setSavingProd(false);
    }
  };

  const handleToggleAvailability = async (product) => {
    const current = product.is_available ?? true;
    setTogglingId(product.id);
    setError('');
    try {
      const updated = await api.patch(`/cardapio/produtos/${product.id}`, {
        is_available: !current,
      });
      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id
            ? { ...p, ...updated, is_available: updated?.is_available ?? !current }
            : p
        )
      );
    } catch (err) {
      setError(err.message || 'Erro ao atualizar disponibilidade do produto.');
    } finally {
      setTogglingId(null);
    }
  };

  const categoryMap = useMemo(() => {
    const map = new Map();
    categories.forEach((c) => map.set(c.id, c.name || c.nome || `Categoria #${c.id}`));
    return map;
  }, [categories]);

  const groupedProducts = useMemo(() => {
    const filtered =
      selectedCategory === 'all'
        ? products
        : products.filter((p) => String(p.category_id) === String(selectedCategory));

    const groups = new Map();
    filtered.forEach((prod) => {
      const catId = prod.category_id ?? 'sem-categoria';
      if (!groups.has(catId)) {
        groups.set(catId, []);
      }
      groups.get(catId).push(prod);
    });

    return Array.from(groups.entries()).map(([catId, items]) => ({
      catId,
      catName:
        catId === 'sem-categoria'
          ? 'Sem Categoria'
          : categoryMap.get(catId) || `Categoria #${catId}`,
      items,
    }));
  }, [products, selectedCategory, categoryMap]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Cardápio</h1>
          <p className="page-subtitle">
            Gerencie categorias, produtos e disponibilidade em tempo real
          </p>
        </div>

        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadMenu} disabled={loading}>
            <RefreshCw size={15} />
            Atualizar
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setShowCategoryForm((v) => !v);
              setShowProductForm(false);
            }}
          >
            <FolderPlus size={15} />
            Nova Categoria
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setShowProductForm((v) => !v);
              setShowCategoryForm(false);
            }}
          >
            <Plus size={15} />
            Novo Produto
          </button>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {showCategoryForm && (
        <form className="card" style={{ marginBottom: '1.25rem' }} onSubmit={handleCreateCategory}>
          <h3 style={{ margin: '0 0 1rem', fontSize: '1rem' }}>Nova Categoria</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Nome da Categoria *</label>
              <input
                type="text"
                className="form-input"
                placeholder="Ex: Lanches, Bebidas..."
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Descrição (opcional)</label>
              <input
                type="text"
                className="form-input"
                placeholder="Breve descrição"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowCategoryForm(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingCat}>
              {savingCat ? 'Salvando...' : 'Salvar Categoria'}
            </button>
          </div>
        </form>
      )}

      {showProductForm && (
        <form className="card" style={{ marginBottom: '1.25rem' }} onSubmit={handleCreateProduct}>
          <h3 style={{ margin: '0 0 1rem', fontSize: '1rem' }}>Novo Produto</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Nome do Produto *</label>
              <input
                type="text"
                className="form-input"
                placeholder="Ex: X-Bacon Artesanal"
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Preço (R$) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-input"
                placeholder="29.90"
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Categoria</label>
              <select
                className="form-input"
                value={prodCatId}
                onChange={(e) => setProdCatId(e.target.value)}
              >
                <option value="">Sem categoria</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name || cat.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Descrição (opcional)</label>
              <input
                type="text"
                className="form-input"
                placeholder="Ingredientes ou detalhes"
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowProductForm(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingProd}>
              {savingProd ? 'Salvando...' : 'Salvar Produto'}
            </button>
          </div>
        </form>
      )}

      <div className="filter-pills">
        <button
          type="button"
          className={`filter-pill ${selectedCategory === 'all' ? 'active' : ''}`}
          onClick={() => setSelectedCategory('all')}
        >
          Todas ({products.length})
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`filter-pill ${String(selectedCategory) === String(cat.id) ? 'active' : ''}`}
            onClick={() => setSelectedCategory(String(cat.id))}
          >
            {cat.name || cat.nome}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card">Carregando cardápio...</div>
      ) : groupedProducts.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          Nenhum produto cadastrado nesta visualização.
        </div>
      ) : (
        groupedProducts.map((group) => (
          <section key={group.catId} className="category-section">
            <h2 className="category-heading">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                <Tag size={16} />
                {group.catName}
              </span>
              <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                {group.items.length} {group.items.length === 1 ? 'item' : 'itens'}
              </span>
            </h2>

            <div className="products-grid">
              {group.items.map((prod) => {
                const available = prod.is_available ?? true;
                return (
                  <article
                    key={prod.id}
                    className={`card product-card ${available ? '' : 'unavailable'}`}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                        <h3 style={{ margin: 0, fontSize: '1rem' }}>{prod.name || prod.nome}</h3>
                        <span className={`badge-status ${available ? 'badge-status-05' : 'badge-status-02'}`}>
                          {available ? 'Disponível' : 'Pausado'}
                        </span>
                      </div>
                      {(prod.description || prod.descricao) && (
                        <p style={{ margin: '0.35rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                          {prod.description || prod.descricao}
                        </p>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)' }}>
                      <span className="product-price">{formatBRL(prod.price ?? prod.preco)}</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={togglingId === prod.id}
                        onClick={() => handleToggleAvailability(prod)}
                      >
                        {available ? <ToggleRight size={16} color="var(--success)" /> : <ToggleLeft size={16} />}
                        {available ? 'Pausar' : 'Ativar'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
