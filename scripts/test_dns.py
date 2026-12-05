import socket
try:
    result = socket.getaddrinfo('postgres-wu8j.railway.internal', 5432)
    print('Resolved:', result)
except Exception as e:
    print(f'Error: {e}')